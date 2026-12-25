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

import type { FailReason, OneClickResult } from "@/lib/one-click-result";
import { readRequests, saveRequests } from "@/lib/store";
import type { MailingList, Subscription } from "@/lib/subscriptions";
import { addToTotals } from "@/lib/totals";
import type { UnsubscribeMethod } from "@/lib/unsubscribe";
import { useSession } from "./session-provider";

const AT_ONCE = 3;

export interface Job {
  list: MailingList;
  sender: Pick<Subscription, "key" | "name">;
  /** Goes up each time the user confirms a selection. */
  batch: number;
  status: "sending" | "sent" | "needs-you" | "failed";
  reason: FailReason | null;
  /** When it was last asked. */
  at: number;
  /** Already in the totals, so asking again must not count twice. */
  counted?: boolean;
  /** Seen to have stopped. Kept here so starting over doesn't lose it. */
  stopped?: boolean;
  /** Their last sign of life when that was decided. */
  quietSince?: number;
}

interface Leave {
  /** Every request so far, by mailing list. Kept in this browser. */
  jobs: ReadonlyMap<string, Job>;
  batch: number;
  start: (chosen: { item: Subscription; lists: MailingList[] }[]) => void;
  /** Asks again, with a newer link if there is one. */
  retry: (ids: string[], method?: UnsubscribeMethod) => void;
  /** The user finished it on the sender's page or by email. */
  markDone: (id: string) => void;
  markStopped: (found: { id: string; since: number }[]) => void;
}

const Context = createContext<Leave | null>(null);

export function useLeave(): Leave {
  const value = useContext(Context);
  if (!value) throw new Error("useLeave needs a LeaveProvider");
  return value;
}

/** Goes to this app's own route. The Google token is never part of it. */
async function askToLeave(url: string): Promise<OneClickResult> {
  try {
    const response = await fetch("/api/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) return await response.json();
  } catch {
    // Falls through: the app itself didn't answer.
  }
  return { status: "failed", reason: "app" };
}

export function LeaveProvider({ children }: { children: ReactNode }) {
  const connected = useSession().state.status === "connected";
  const [jobs, setJobs] = useState<ReadonlyMap<string, Job>>(new Map());
  const [batch, setBatch] = useState(0);
  // The latest jobs, for requests that finish between renders.
  const latest = useRef<ReadonlyMap<string, Job>>(jobs);
  const queue = useRef<string[]>([]);
  const active = useRef(0);
  const counted = useRef(new Set<string>());
  /** Changes on disconnect, so late answers are ignored. */
  const round = useRef(0);

  const put = useCallback((changed: Job[]) => {
    const next = new Map(latest.current);
    for (const job of changed) next.set(job.list.id, job);
    latest.current = next;
    setJobs(next);
    void saveRequests(changed.map((job) => ({ id: job.list.id, value: job })));
  }, []);

  /** `job` is how it was before it was accepted. */
  const countSent = useCallback((job: Job) => {
    // A sender counts as left once every list picked from it was accepted.
    const { key } = job.sender;
    const whole = [...latest.current.values()].every(
      (other) => other.sender.key !== key || other.status === "sent",
    );
    const newlyLeft = whole && !counted.current.has(key);
    if (newlyLeft) counted.current.add(key);
    addToTotals({
      sent: 1,
      fewerPerMonth: job.counted ? 0 : job.list.perMonth,
      sendersLeft: newlyLeft ? 1 : 0,
    });
  }, []);

  const finish = useCallback(
    (id: string, result: OneClickResult) => {
      const job = latest.current.get(id);
      if (!job) return;
      const status = result.status === "unclear" ? "needs-you" : result.status;
      put([
        {
          ...job,
          status,
          reason: result.status === "failed" ? result.reason : null,
          counted: job.counted || status === "sent",
        },
      ]);
      if (status === "needs-you") return addToTotals({ needsYou: 1 });
      if (status === "failed") return addToTotals({ failed: 1 });
      countSent(job);
    },
    [put, countSent],
  );

  const markDone = useCallback(
    (id: string) => {
      const job = latest.current.get(id);
      if (!job || job.status === "sending") return;
      put([{ ...job, status: "sent", reason: null, at: Date.now(), counted: true, stopped: false, quietSince: undefined }]);
      countSent(job);
    },
    [put, countSent],
  );

  const markStopped = useCallback(
    (found: { id: string; since: number }[]) => {
      const jobs = found.flatMap(({ id, since }) => {
        const job = latest.current.get(id);
        return job ? [{ ...job, stopped: true, quietSince: since }] : [];
      });
      if (jobs.length > 0) put(jobs);
    },
    [put],
  );

  const work = useCallback(async () => {
    const mine = round.current;
    active.current++;
    for (let id = queue.current.shift(); id !== undefined; id = queue.current.shift()) {
      const method = latest.current.get(id)?.list.method;
      if (method?.kind !== "one-click") continue;
      const result = await askToLeave(method.url);
      if (round.current !== mine) return;
      finish(id, result);
    }
    active.current--;
  }, [finish]);

  const send = useCallback(
    (ids: string[]) => {
      queue.current.push(...ids);
      for (let i = active.current; i < AT_ONCE; i++) void work();
    },
    [work],
  );

  const start = useCallback<Leave["start"]>(
    (chosen) => {
      const next = batch + 1;
      const added = chosen.flatMap(({ item, lists }) =>
        lists.map((list): Job => ({
          list,
          sender: { key: item.key, name: item.name },
          batch: next,
          status: list.method.kind === "one-click" ? "sending" : "needs-you",
          reason: null,
          at: Date.now(),
        })),
      );
      const sending = added.filter((job) => job.status === "sending");
      setBatch(next);
      put(added);
      addToTotals({ requests: added.length, needsYou: added.length - sending.length });
      send(sending.map((job) => job.list.id));
    },
    [batch, put, send],
  );

  const retry = useCallback(
    (ids: string[], method?: UnsubscribeMethod) => {
      const again = ids
        .map((id) => latest.current.get(id))
        .map((job) => job && method ? { ...job, list: { ...job.list, method } } : job)
        .filter(
          (job) => job && job.status !== "sending" && job.list.method.kind === "one-click",
        ) as Job[];
      put(again.map((job) => ({ ...job, status: "sending", reason: null, at: Date.now(), stopped: false, quietSince: undefined })));
      addToTotals({ requests: again.length });
      send(again.map((job) => job.list.id));
    },
    [put, send],
  );

  const reset = useCallback(() => {
    round.current++;
    queue.current = [];
    active.current = 0;
    counted.current = new Set();
    latest.current = new Map();
    setJobs(latest.current);
    setBatch(0);
  }, []);

  useEffect(() => {
    if (!connected) return;
    let current = true;
    void readRequests<Job>().then((saved) => {
      if (!current || saved.length === 0) return;
      const next = new Map(latest.current);
      for (const job of saved) {
        if (next.has(job.list.id)) continue;
        // The page closed before an answer came, so we can't know: let them retry.
        next.set(job.list.id, job.status === "sending" ? { ...job, status: "failed", reason: "app" } : job);
        if (job.status === "sent") counted.current.add(job.sender.key);
      }
      latest.current = next;
      setJobs(next);
      setBatch((batch) => Math.max(batch, ...saved.map((job) => job.batch)));
    });
    return () => {
      current = false;
      reset(); // runs on disconnect
    };
  }, [connected, reset]);

  const busy = [...jobs.values()].some((job) => job.status === "sending");
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const value = useMemo(() => ({ jobs, batch, start, retry, markDone, markStopped }), [jobs, batch, start, retry, markDone, markStopped]);
  return <Context value={value}>{children}</Context>;
}
