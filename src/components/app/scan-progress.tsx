"use client";

import { ArrowRight, Bell, BellOff, Play, Square } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { BATCH } from "@/lib/gmail/scan";
import { findFlow } from "@/lib/flow";
import { readNotify, toggleNotify, watchNotify } from "@/lib/notify";
import { categoryOf } from "@/lib/rules";
import { groupSenders } from "@/lib/senders";
import { cn } from "@/lib/utils";
import { Count, Counter } from "./counter";
import { FlowChart } from "./flow-chart";
import { Heading } from "./heading";
import { OtherSenders, ReadStats } from "./mail-stats";
import { usePicks } from "./pick-provider";
import { ScanProblemAlert } from "./scan-problem";
import { useScan, type ScanState } from "./scan-provider";
import { logoDomain, SenderLogo } from "./sender-logo";
import { AccountMenu } from "./site-chrome";
import { SortingArt } from "./sorting-art";

const EMAILS_PER_SECOND = 4.6;
const number = (n: number) => n.toLocaleString("en");

export function duration(emails: number): string {
  const minutes = Math.ceil(emails / EMAILS_PER_SECOND / 60);
  if (minutes < 60) return `${Math.max(minutes, 1)} min`;
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

/** `goal` marks where the current run will end. */
function Bar({ value, goal = 0, label, className }: { value: number; goal?: number; label: string; className?: string }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.floor(value * 100)}
      className={`relative overflow-hidden rounded-full ${className}`}
    >
      <div
        className="absolute inset-0 origin-left bg-current opacity-20 transition-transform duration-1000 ease-linear"
        style={{ transform: `scaleX(${Math.min(goal, 1)})` }}
      />
      <div
        className="h-full origin-left rounded-full bg-current transition-transform duration-1000 ease-linear"
        style={{ transform: `scaleX(${value})` }}
      />
    </div>
  );
}

function statusText(scan: ScanState): string {
  if (scan.total === 0) return scan.paused ? "Stopped" : "Finding your next emails…";
  const run = `${number(scan.checked)} of ${number(scan.total)} in this run`;
  if (scan.paused) return `Stopped · ${run}`;
  if (scan.waiting) return `Gmail needs a short break · ${run}`;
  return `${run} · about ${duration(scan.total - scan.checked)} left`;
}

/** How much of the mailbox is done, ever. Only starting over takes it back to 0. */
function mailboxShare({ status, mailbox, checkedEver, total, checked }: ScanState) {
  if (mailbox === 0) return { share: 0, goal: 0 };
  const running = status === "scanning" && total > 0;
  return {
    share: Math.min(checkedEver / mailbox, 1),
    goal: running ? (checkedEver + total - checked) / mailbox : 0,
  };
}

/** One button that stops the scan, then starts it again from the same place. */
function StopStart({ variant }: { variant: "outline" | "tile" }) {
  const { scan, setPaused } = useScan();
  return (
    <Button size="tall" variant={variant} className="min-w-28" onClick={() => setPaused(!scan.paused)}>
      {scan.paused ? <Play aria-hidden /> : <Square aria-hidden />}
      {scan.paused ? "Start" : "Stop"}
    </Button>
  );
}

function NotifyButton() {
  const state = useSyncExternalStore(watchNotify, readNotify, () => "off" as const);
  if (state === "unsupported") return null;
  if (state === "blocked") return <p>Notifications are blocked in your browser&rsquo;s settings for this page.</p>;
  return (
    <Button
      size="tall"
      variant="tile"
      aria-pressed={state === "on"}
      className="self-start"
      onClick={() => void toggleNotify()}
    >
      {state === "on" ? <Bell aria-hidden /> : <BellOff aria-hidden />}
      {state === "on" ? "Notification on" : "Notify me"}
    </Button>
  );
}

const TOP = 9;

/** Checks the next batch, or everything that's left. */
export function NextBatch({ variant }: { variant: "secondary" | "tile" }) {
  const { scan, start, resume } = useScan();
  const left = Math.max(scan.mailbox - scan.checkedEver, 0);
  const next = Math.min(left, BATCH);
  if (scan.unfinished) {
    return (
      <Button size="tall" variant={variant} onClick={resume}>
        <Play aria-hidden /> Continue · {duration(Math.min(left, scan.unfinished.left ?? left))}
      </Button>
    );
  }
  return (
    <>
      <Button size="tall" variant={variant} onClick={() => start({})}>
        <Play aria-hidden />
        {left === 0 ? "Check for new emails" : `Check next ${number(next)} · ${duration(next)}`}
      </Button>
      {left > BATCH && (
        <Button size="tall" variant={variant === "tile" ? "tile" : "outline"} onClick={() => start({ everything: true })}>
          <Play aria-hidden /> Check all · {duration(left)}
        </Button>
      )}
    </>
  );
}

/** Shown from the click on Start until the first emails arrive. */
function Starting() {
  const { scan } = useScan();
  return (
    <div className="m-auto flex flex-col items-center gap-6 py-8 text-center">
      <SortingArt className="w-full max-w-md" />
      <div>
        <p role="status" className="text-2xl font-semibold">
          {scan.paused ? "Stopped" : scan.total === 0 ? "Finding your emails" : "Opening the newest ones"}
          {!scan.paused && (
            <span aria-hidden className="loading-dots">
              <span>.</span>
              <span>.</span>
              <span>.</span>
            </span>
          )}
        </p>
        <p className="mt-1 text-lg text-muted-foreground">
          {scan.listed > 0 ? `${number(scan.listed)} found` : "This takes a few seconds"}
        </p>
      </div>
      <StopStart variant="outline" />
    </div>
  );
}

/** The flow of mail, live during a scan and still there afterwards. */
export function ScanView() {
  const { scan } = useScan();
  const { setView } = usePicks();
  const { records, total, checked } = scan;
  const scanning = scan.status === "scanning";
  const senders = useMemo(() => groupSenders(records), [records]);
  const flow = useMemo(() => findFlow(records), [records]);
  const { share, goal } = mailboxShare(scan);
  const heading = scanning ? "Checking your mailbox" : "Your mail flow";

  if (scanning && records.length === 0) {
    return (
      <>
        <Heading actions={<AccountMenu />}>{heading}</Heading>
        <Starting />
      </>
    );
  }

  const choose = (
    <Button size="tall" variant="ink" className="self-start" onClick={() => setView("list")}>
      Choose senders <ArrowRight aria-hidden />
    </Button>
  );
  return (
    <>
      <Heading actions={<AccountMenu />}>{heading}</Heading>
      <ScanProblemAlert className="mb-4" />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <section aria-label="Progress" className="flex flex-col gap-5 rounded-3xl bg-sky p-6 text-on-tile">
          <p className="tabular-nums">
            <Counter
              value={scan.checkedEver}
              className="mr-1.5 inline-block align-baseline text-6xl leading-none font-semibold"
            />{" "}
            <span className="text-xl">of {number(scan.mailbox)} emails checked</span>
          </p>
          <Bar
            value={share}
            goal={goal}
            label="Emails checked"
            className={cn("h-3.5 bg-white/70 text-progress", scanning && !scan.paused && "scan-shine")}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <p className="flex-1 basis-24">{scanning ? statusText(scan) : `${Math.floor(share * 100)}% of your mailbox`}</p>
            {scanning ? <StopStart variant="tile" /> : <NextBatch variant="tile" />}
            {scanning && choose}
          </div>
          {/* Spoken in quarters, so a screen reader isn't talking all the time. */}
          <p role="status" className="sr-only">
            {scanning ? total > 0 && `${Math.floor((checked / total) * 4) * 25}% of this run checked` : "Finished checking"}
          </p>
        </section>
        <section className="flex flex-col justify-between gap-5 rounded-3xl bg-butter p-6 text-on-tile">
          <h2 className="text-2xl leading-snug font-semibold text-balance">
            {scanning
              ? "Carry on with other work, and keep this tab open"
              : `${number(senders.length)} senders are sorted and ready`}
          </h2>
          {scanning ? <NotifyButton /> : choose}
        </section>

        <FlowChart flow={flow} live={scanning} />
        <section className="min-w-0 rounded-3xl bg-card p-6">
          <h2 className="text-xl font-semibold">Top senders{scanning && " so far"}</h2>
          <ol className="mt-3">
            {senders.slice(0, TOP).map(({ key, name, emails }) => (
              <li key={key} className="flex items-center gap-3.5 py-1.5">
                <SenderLogo name={name} domain={logoDomain(key)} category={categoryOf(emails[0], emails[0].category)} />
                <div className="min-w-0 flex-1">
                  <p className="flex justify-between gap-3">
                    <span className="truncate font-semibold">{name}</span>
                    <Count value={emails.length} className="font-semibold" />
                  </p>
                  <span
                    aria-hidden
                    className="mt-1 block h-1.5 origin-left rounded-full bg-bar transition-transform duration-1000 ease-linear"
                    style={{ transform: `scaleX(${emails.length / senders[0].emails.length})` }}
                  />
                </div>
              </li>
            ))}
          </ol>
        </section>

        <OtherSenders dots={flow.categories.find(({ key }) => key === "other")!.dots} live={scanning} />
        <ReadStats senders={senders} />
      </div>
    </>
  );
}

/** The slim strip above the list. */
export function MailboxStrip({ fresh, onShowFresh }: { fresh: number; onShowFresh: () => void }) {
  const { scan } = useScan();
  const { status, mailbox, checkedEver } = scan;
  const scanning = status === "scanning";
  const { share, goal } = mailboxShare(scan);

  return (
    <section
      aria-label="Mailbox progress"
      className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl bg-card px-5 py-3.5"
    >
      <div className="min-w-0 flex-1 basis-72">
        <p className="flex flex-wrap justify-between gap-x-3 tabular-nums">
          <span>
            <Count value={checkedEver} className="font-bold" /> of {number(mailbox)} emails checked
          </span>
          <span className="text-muted-foreground">
            {scanning ? statusText(scan) : `${Math.floor(share * 100)}%`}
          </span>
        </p>
        <Bar value={share} goal={goal} label="Mailbox checked" className="mt-2 h-2 bg-muted text-bar" />
      </div>
      <div className="flex flex-wrap gap-2">
        {fresh > 0 && (
          <Button size="tall" variant="secondary" onClick={onShowFresh}>
            <ArrowRight aria-hidden /> Show {number(fresh)} new
          </Button>
        )}
        {scanning ? (
          <StopStart variant="outline" />
        ) : (
          <NextBatch variant="secondary" />
        )}
      </div>
    </section>
  );
}
