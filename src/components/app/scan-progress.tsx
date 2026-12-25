"use client";

import { ArrowRight, Bell, FastForward, Play, RefreshCw, Square } from "lucide-react";
import { useMemo, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { BATCH } from "@/lib/gmail/scan";
import { readNotify, toggleNotify, watchNotify } from "@/lib/notify";
import { categoryOf } from "@/lib/rules";
import { groupSenders } from "@/lib/senders";
import { cn } from "@/lib/utils";
import { Count, Counter } from "./counter";
import { Heading } from "./heading";
import { ReadStats } from "./mail-stats";
import { usePicks } from "./pick-provider";
import { Pile } from "./pile";
import { ScanProblemAlert } from "./scan-problem";
import { useScan, type ScanState } from "./scan-provider";
import { ScrollArea } from "./scroll-area";
import { logoDomain, SenderLogo } from "./sender-logo";
import { MiniStamp } from "./stamp";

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
        className="absolute inset-0 origin-left bg-primary opacity-25 transition-transform duration-1000 ease-linear"
        style={{ transform: `scaleX(${Math.min(goal, 1)})` }}
      />
      <div
        className="h-full origin-left bg-current transition-transform duration-1000 ease-linear"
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
  return `${run} · ${duration(scan.total - scan.checked)} left`;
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
function StopStart() {
  const { scan, setPaused } = useScan();
  return (
    <Button variant="paper" className="min-w-28" onClick={() => setPaused(!scan.paused)}>
      {scan.paused ? <Play aria-hidden /> : <Square aria-hidden />}
      {scan.paused ? "Start" : "Stop"}
    </Button>
  );
}

/** Turns it off again. Turning it on is offered by notify-offer.tsx. */
function NotifyButton() {
  const state = useSyncExternalStore(watchNotify, readNotify, () => "off" as const);
  if (state !== "on") return null;
  return (
    <Button variant="line" aria-pressed onClick={() => void toggleNotify()}>
      <Bell aria-hidden /> Notification on
    </Button>
  );
}

const TOP = 10;
const PILE = 50;

/** Checks the next batch, or everything that's left. */
export function NextBatch() {
  const { scan, start, resume } = useScan();
  const left = Math.max(scan.mailbox - scan.checkedEver, 0);
  const next = Math.min(left, BATCH);
  if (scan.unfinished) {
    return (
      <Button variant="paper" onClick={resume}>
        <Play aria-hidden /> Continue · {duration(Math.min(left, scan.unfinished.left ?? left))}
      </Button>
    );
  }
  return (
    <>
      <Button variant="paper" onClick={() => start({})}>
        {left === 0 ? <RefreshCw aria-hidden /> : <Play aria-hidden />}
        {left === 0 ? "Check for new emails" : `Check next ${number(next)} · ${duration(next)}`}
      </Button>
      {left > BATCH && (
        <Button variant="line" onClick={() => start({ everything: true })}>
          <FastForward aria-hidden /> Check all · {duration(left)}
        </Button>
      )}
    </>
  );
}

/** The heap of mail, growing as emails are read. Bigger stamps mean more emails. */
export function ScanView() {
  const { scan } = useScan();
  const { setView } = usePicks();
  const { records, total, checked } = scan;
  const scanning = scan.status === "scanning";
  const senders = useMemo(() => groupSenders(records), [records]);
  const pieces = useMemo(
    () =>
      senders.slice(0, PILE).map(({ key, name, emails }) => ({
        key,
        name,
        weight: emails.length,
        category: categoryOf(emails[0], emails[0].category),
      })),
    [senders],
  );
  const { share, goal } = mailboxShare(scan);
  const starting = scanning && records.length === 0;

  return (
    <>
      <Heading
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {scanning && <NotifyButton />}
            {scanning ? <StopStart /> : <NextBatch />}
            {records.length > 0 && (
              <Button onClick={() => setView("list")}>
                Choose senders <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        }
      >
        {scanning ? "Checking your mailbox" : "Your pile of mail"}
      </Heading>
      <ScanProblemAlert className="mb-4" />
      <div className="grid flex-1 gap-4 lg:grid-cols-[minmax(0,1fr)_21rem] panes:min-h-0 panes:grid-rows-[minmax(0,1fr)]">
        <section aria-label="Progress" className="relative flex min-h-[34rem] flex-col panes:mb-6 panes:min-h-0 overflow-hidden rounded-lg bg-well">
          <Bar
            value={share}
            goal={goal}
            label="Emails checked"
            className={cn("h-3 rounded-none! bg-on-table/10 text-primary", starting && !scan.paused && "airmail airmail-moving")}
          />
          <div className="pointer-events-none relative z-1 space-y-2 p-4 sm:p-5">
            {starting ? (
              <p role="status" className="display text-4xl sm:text-5xl">
                {scan.paused ? "Stopped" : scan.total === 0 ? "Finding your emails" : "Opening the newest"}
                {!scan.paused && (
                  <span aria-hidden className="loading-dots">
                    <span>.</span>
                    <span>.</span>
                    <span>.</span>
                  </span>
                )}
              </p>
            ) : (
              <p className="tabular-nums">
                <Counter value={scan.checkedEver} className="display mr-1.5 inline-block align-baseline text-5xl sm:text-7xl" />{" "}
                <span className="font-semibold">of {number(scan.mailbox)} emails checked</span>
              </p>
            )}
            <div className="font-semibold tabular-nums">
              <p>
                {starting
                  ? scan.listed > 0
                    ? `${number(scan.listed)} found`
                    : "This takes a few seconds"
                  : scanning
                    ? statusText(scan)
                    : `${Math.floor(share * 100)}% of your mailbox`}
              </p>
              {scanning && <p className="font-medium">Carry on with other work, and keep this tab open</p>}
            </div>
          </div>
          {/* Spoken in quarters, so a screen reader isn't talking all the time. */}
          <p role="status" className="sr-only">
            {scanning ? total > 0 && `${Math.floor((checked / total) * 4) * 25}% of this run checked` : "Finished checking"}
          </p>
          <Pile
            items={pieces}
            fill={scanning ? 0.14 + 0.24 * Math.min(checked / Math.max(total, 1), 1) : 0.38}
            min={36}
            max={230}
            className="absolute! inset-0"
            render={({ key, name, category, weight }) => (
              <MiniStamp name={name} senderKey={key} category={category} count={weight} />
            )}
          />
        </section>

        <ScrollArea name="top-senders" side="Your mail so far" className="panes:[--before:0.75rem]">
          <ReadStats senders={senders} />
          <section className="mt-4 min-w-0 flex-1 rounded-lg bg-card p-4 text-card-foreground">
            <h2 className="display text-xl">Top senders{scanning && " so far"}</h2>
            <ol className="mt-2">
              {senders.slice(0, TOP).map(({ key, name, emails }) => {
                const category = categoryOf(emails[0], emails[0].category);
                return (
                  <li key={key} className="flex items-center gap-3 py-1.5">
                    <SenderLogo name={name} domain={logoDomain(key)} category={category} className="size-9" />
                    <div className="min-w-0 flex-1">
                      <p className="flex justify-between gap-3">
                        <span className="truncate font-semibold">{name}</span>
                        <Count value={emails.length} className="font-bold" />
                      </p>
                      <span
                        aria-hidden
                        className="mt-1 block h-1.5 origin-left transition-transform duration-1000 ease-linear"
                        style={{
                          background: `var(--${category})`,
                          transform: `scaleX(${emails.length / senders[0].emails.length})`,
                        }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </ScrollArea>
      </div>
    </>
  );
}

/**
 * How far the check has come, next to the title of the list. Its width is fixed
 * and the bar takes up the slack, so nothing moves when a run starts or stops.
 */
export function MailboxStrip() {
  const { scan } = useScan();
  const { status, mailbox, checkedEver } = scan;
  const { share, goal } = mailboxShare(scan);

  return (
    <section
      aria-label="Mailbox progress"
      className="flex w-full min-w-0 items-end gap-x-4 gap-y-3 max-sm:flex-wrap lg:w-[40rem]"
    >
      <div className="min-w-0 flex-1 max-sm:basis-full">
        <div className="flex flex-wrap justify-between gap-x-4 text-sm tabular-nums">
          <p className="font-semibold">
            <Counter value={checkedEver} /> of {number(mailbox)} emails checked
          </p>
          <p className="truncate max-sm:min-h-5 max-sm:basis-full">{status === "scanning" && statusText(scan)}</p>
        </div>
        <Bar value={share} goal={goal} label="Mailbox checked" className="my-1.5 h-2 bg-on-table/10 text-primary" />
      </div>
      <div className="flex flex-wrap gap-2 sm:shrink-0">{status === "scanning" ? <StopStart /> : <NextBatch />}</div>
    </section>
  );
}
