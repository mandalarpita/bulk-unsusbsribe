"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ScanError, type ScanProblem } from "@/lib/gmail/api";
import { PauseGate } from "@/lib/gmail/pause";
import { RateLimiter } from "@/lib/gmail/rate-limit";
import { BATCH, coverageOf, scanMailbox, type EmailRecord, type Tops } from "@/lib/gmail/scan";
import { notify } from "@/lib/notify";
import {
  clearEverything,
  clearScan,
  readEmails,
  readFacts,
  readSeen,
  saveChecked,
  saveFacts,
  type Choices,
  type Unfinished,
} from "@/lib/store";
import type { Covered } from "@/lib/tracking";
import { useSession } from "./session-provider";

export interface ScanState {
  /** Goes up when results are cleared, so choices start fresh too. */
  run: number;
  status: "loading" | "idle" | "scanning";
  /** Emails found so far while listing the mailbox. */
  listed: number;
  /** Emails in this run, and how many are done. 0 until Gmail has listed them. */
  total: number;
  checked: number;
  /** Received emails in the mailbox, and how many were ever checked. */
  mailbox: number;
  checkedEver: number;
  records: EmailRecord[];
  wroteTo: ReadonlySet<string>;
  includePersonal: boolean;
  waiting: boolean;
  paused: boolean;
  problem: ScanProblem | null;
  /** While idle: a run that was stopped or cut short, which can be carried on. */
  unfinished: Unfinished | null;
  /** Choices from before the page was reloaded. */
  saved: Choices | null;
  covered: Covered | null;
}

const START: ScanState = {
  run: 0,
  status: "loading",
  listed: 0,
  total: 0,
  checked: 0,
  mailbox: 0,
  checkedEver: 0,
  records: [],
  wroteTo: new Set(),
  includePersonal: false,
  waiting: false,
  paused: false,
  problem: null,
  unfinished: null,
  saved: null,
  covered: null,
};

interface Scan {
  scan: ScanState;
  /** Checks the next batch, or everything that's left. */
  start: (options: { includePersonal?: boolean; everything?: boolean }) => void;
  /** Carries on a run that was cut short, with its count. */
  resume: () => void;
  setPaused: (paused: boolean) => void;
  /** Forgets the results, but not the senders already left. */
  startOver: () => void;
}

const ScanContext = createContext<Scan | null>(null);

export function useScan(): Scan {
  const scan = useContext(ScanContext);
  if (!scan) throw new Error("useScan needs a ScanProvider");
  return scan;
}

const LOCK = "bulk-unsubscribe-scan";
const FLUSH_MS = 1000;

/** Two tabs scanning at once would break Gmail's limit, so only one may. */
async function alone(signal: AbortSignal, work: () => Promise<void>): Promise<void> {
  if (!navigator.locks) return work();
  let started = false;
  try {
    await navigator.locks.request(
      LOCK,
      { signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]) },
      () => {
        started = true;
        return work();
      },
    );
  } catch (error) {
    if (!started && !signal.aborted) throw new ScanError("other-tab");
    throw error;
  }
}

/** Runs scans, and keeps their results in this browser. */
export function ScanProvider({ children }: { children: ReactNode }) {
  const { state: session, getToken, expire } = useSession();
  const [scan, setScan] = useState<ScanState>(START);
  const running = useRef<AbortController | null>(null);
  const gate = useRef<PauseGate>(null);
  const seen = useRef(new Set<string>());
  const dates = useRef(new Map<string, number | null>());
  const personal = useRef(false);
  // Where the current run is, so stopping or reloading never loses the place.
  const progress = useRef<Unfinished | null>(null);
  const stopped = useRef(false);
  // Shared by every scan in this tab, because Gmail counts them together.
  const [limiter] = useState(() => new RateLimiter());

  const begin = useCallback(
    (left: number | null, done = 0) => {
      const limit = left ?? Infinity;
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      const { signal } = controller;
      gate.current = new PauseGate();
      progress.current = { left, done };
      stopped.current = false;
      const includePersonal = personal.current;
      setScan((s) => ({
        ...s,
        status: "scanning",
        listed: 0,
        total: 0,
        checked: done,
        unfinished: null,
        includePersonal,
        waiting: false,
        paused: false,
        problem: null,
      }));

      // Ignores anything that arrives after this scan was stopped or replaced.
      const update = (change: (current: ScanState) => ScanState) => {
        if (running.current === controller) setScan(change);
      };

      // Results are shown and saved about once a second, not for every email.
      let ids: string[] = [];
      let found: EmailRecord[] = [];
      let addresses: string[] = [];
      let received = 0;
      let lastFlush = 0;
      let before = 0;
      let checkedInScan = 0;
      const wroteTo = new Set<string>();
      // How far back everything is checked. Worked out as the scan goes, because
      // a big mailbox can take hours and new emails are always read first.
      let coverage: (() => (Covered & { tops: Tops }) | null) | null = null;
      const flush = () => {
        lastFlush = Date.now();
        if (running.current !== controller || ids.length === 0) return;
        const [newIds, newEmails, newAddresses] = [ids, found, addresses];
        [ids, found, addresses] = [[], [], []];
        for (const id of newIds) seen.current.add(id);
        for (const email of newEmails) dates.current.set(email.id, email.date);
        for (const address of newAddresses) wroteTo.add(address);
        const covered = coverage?.() ?? null;
        checkedInScan += newIds.length;
        const checkedEver = before + received;
        progress.current = { left: left === null ? null : Math.max(left - received, 0), done: done + checkedInScan };
        setScan((s) => {
          const all = newAddresses.length ? new Set([...s.wroteTo, ...newAddresses]) : s.wroteTo;
          return {
            ...s,
            checked: s.checked + newIds.length,
            checkedEver,
            records: newEmails.length ? [...s.records, ...newEmails] : s.records,
            wroteTo: all,
            covered: covered ? { from: covered.from, at: covered.at } : s.covered,
          };
        });
        void saveChecked(newIds, newEmails, {
          checked: checkedEver,
          wroteTo: [...wroteTo],
          unfinished: { ...progress.current, stopped: stopped.current },
          ...(covered && { covered }),
        });
      };

      const work = async () => {
        const facts = await readFacts();
        for (const address of facts.wroteTo ?? []) wroteTo.add(address);
        signal.throwIfAborted();
        // Saved before listing starts, so a reload during it carries on too.
        void saveFacts({ includePersonal, unfinished: { ...progress.current!, stopped: stopped.current } });
        const startedAt = Date.now();
        await scanMailbox(
          {
            getToken,
            limiter,
            gate: gate.current!,
            signal,
            onWaiting: (waiting) => update((s) => (s.waiting === waiting ? s : { ...s, waiting })),
          },
          { includePersonal, seen: new Set(seen.current), limit },
          {
            onListing: (listed) => update((s) => ({ ...s, listed })),
            onListed: (lists) => {
              coverage = () => {
                const { caughtUp, restarted, reach, tops } = coverageOf(
                  lists,
                  seen.current,
                  facts.covered?.tops,
                  (id) => dates.current.get(id) ?? null,
                );
                if (!caughtUp) return null;
                const from = Math.min(reach, restarted ? startedAt : (facts.covered?.from ?? startedAt));
                return { from, at: startedAt, tops };
              };
            },
            onTotal: ({ batch, mailbox, before: earlier }) => {
              before = earlier;
              update((s) => ({ ...s, total: done + batch, mailbox, checkedEver: earlier }));
              if (running.current === controller) {
                void saveFacts({ mailbox, checked: earlier });
              }
            },
            onChecked: (id, email, to) => {
              ids.push(id);
              if (email) found.push(email);
              if (to.length) addresses.push(...to);
              else received++;
              if (Date.now() - lastFlush >= FLUSH_MS) flush();
            },
          },
        );
        if (running.current !== controller) return;
        flush();
        // Nothing new to read is also an answer.
        const covered = coverage?.();
        if (!covered) return;
        void saveFacts({ covered });
        update((s) => ({ ...s, covered: { from: covered.from, at: covered.at } }));
      };

      alone(signal, work).then(
        () => {
          flush();
          if (running.current !== controller) return;
          running.current = null;
          progress.current = null;
          setScan((s) => ({ ...s, status: "idle", waiting: false }));
          void saveFacts({ unfinished: undefined });
          if (checkedInScan > 0) {
            notify("Your emails are sorted", `${(done + checkedInScan).toLocaleString("en")} checked. Ready when you are.`);
          }
        },
        (error: unknown) => {
          if (signal.aborted) return;
          flush();
          running.current = null;
          controller.abort(); // stops the other requests too
          const problem = error instanceof ScanError ? error.problem : "unknown";
          if (problem === "signed-out") return expire(); // carries on after reconnecting
          const unfinished = progress.current;
          setScan((s) => ({ ...s, status: "idle", waiting: false, paused: false, problem, unfinished }));
          if (problem === "other-tab") return; // the other tab keeps its own place
          if (unfinished) void saveFacts({ unfinished: { ...unfinished, stopped: true } });
          notify("The scan stopped early", "Open the app to see why.");
        },
      );
    },
    [getToken, expire, limiter],
  );

  const account = session.status === "connected" ? session.account.emailAddress : null;
  useEffect(() => {
    if (!account) return;
    let current = true;
    void (async () => {
      let facts = await readFacts();
      if (!current) return;
      if (facts.account !== account) {
        await clearEverything(); // never mix two people's results
        await saveFacts({ account });
        facts = {};
      }
      const [emails, ids] = await Promise.all([readEmails(), readSeen()]);
      if (!current) return;
      seen.current = new Set(ids);
      dates.current = new Map(emails.map(({ id, date }) => [id, date]));
      personal.current = facts.includePersonal ?? false;
      const { unfinished } = facts;
      setScan((s) => ({
        ...s,
        status: "idle",
        unfinished: unfinished ? { left: unfinished.left, done: unfinished.done ?? 0 } : null,
        saved: facts.choices ?? null,
        covered: facts.covered ?? null,
        records: emails,
        wroteTo: new Set(facts.wroteTo),
        includePersonal: personal.current,
        mailbox: facts.mailbox ?? 0,
        checkedEver: facts.checked ?? 0,
      }));
      // The page was reloaded or closed in the middle of a run: carry on, unless it was stopped.
      if (unfinished && !unfinished.stopped) begin(unfinished.left, unfinished.done ?? 0);
    })();
    return () => {
      current = false;
      running.current?.abort();
      running.current = null;
      seen.current = new Set();
      setScan((s) => ({ ...START, run: s.run + 1 }));
    };
  }, [account, begin]);

  const start = useCallback<Scan["start"]>(
    ({ includePersonal, everything }) => {
      if (includePersonal !== undefined) personal.current = includePersonal;
      begin(everything ? null : BATCH);
    },
    [begin],
  );

  const { unfinished } = scan;
  const resume = useCallback(() => {
    if (unfinished) begin(unfinished.left, unfinished.done);
  }, [begin, unfinished]);

  const setPaused = useCallback((paused: boolean) => {
    if (paused) gate.current?.pause();
    else gate.current?.resume();
    stopped.current = paused; // a reload keeps it stopped, in the same place
    if (progress.current) void saveFacts({ unfinished: { ...progress.current, stopped: paused } });
    setScan((s) => ({ ...s, paused }));
  }, []);

  const startOver = useCallback(async () => {
    running.current?.abort();
    running.current = null;
    progress.current = null;
    await clearScan();
    if (account) await saveFacts({ account });
    seen.current = new Set();
    setScan((s) => ({ ...START, status: "idle", run: s.run + 1, includePersonal: s.includePersonal }));
  }, [account]);

  const value = useMemo(
    () => ({ scan, start, resume, setPaused, startOver: () => void startOver() }),
    [scan, start, resume, setPaused, startOver],
  );
  return <ScanContext value={value}>{children}</ScanContext>;
}
