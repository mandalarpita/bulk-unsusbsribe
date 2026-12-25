"use client";

import { ArrowLeft, Mail, MailX, RotateCcw } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";

import { Button } from "@/components/ui/button";
import { play } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { Count } from "./counter";
import { Heading } from "./heading";
import { JobGroup } from "./job-card";
import { useLeave, type Job } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { ScrollArea } from "./scroll-area";
import { number } from "./subscription-details";
import { useTracking } from "./use-tracking";

const COLOURS = ["shopping", "social", "finance", "travel", "work", "news", "bills"];

/** Envelopes flying off when the last request is out. */
function Burst() {
  return (
    <div aria-hidden className="burst pointer-events-none fixed inset-0 z-40 overflow-hidden">
      {Array.from({ length: 34 }, (_, i) => {
        // Spread by the golden angle, so it looks random but never clumps.
        const angle = i * 2.4;
        const far = 26 + ((i * 17) % 40);
        return (
          <span
            key={i}
            className="top-[42%] left-1/2 grid h-8 w-11 place-items-center text-ink"
            style={
              {
                "--x": `${(Math.cos(angle) * far).toFixed(1)}vw`,
                "--y": `${(Math.sin(angle) * far).toFixed(1)}vh`,
                "--r": `${((i * 73) % 300) - 150}deg`,
                "--wait": `${(i % 7) * 35}ms`,
                background: `var(--${COLOURS[i % COLOURS.length]})`,
              } as CSSProperties
            }
          >
            <Mail className="size-5" />
          </span>
        );
      })}
    </div>
  );
}

/** What happened to the requests just confirmed. */
export function DoneScreen() {
  const { jobs, batch, retry } = useLeave();
  const { setView } = usePicks();
  const tracked = useTracking();
  const mine = [...jobs.values()].filter((job) => job.batch === batch);
  const by = (status: Job["status"]) => mine.filter((job) => job.status === status);
  const [sending, sent, needsYou, failed] = [by("sending"), by("sent"), by("needs-you"), by("failed")];
  const busy = sending.length > 0;
  const fewer = Math.round(sent.reduce((sum, job) => sum + job.list.perMonth, 0));
  const title = busy
    ? "Sending your requests"
    : needsYou.length > 0
      ? "Almost done"
      : failed.length === mine.length
        ? "That didn't work"
        : "All done";

  // Only right after sending, not when coming back to this page.
  const [wasBusy, setWasBusy] = useState(busy);
  const [party, setParty] = useState(false);
  if (busy !== wasBusy) {
    setWasBusy(busy);
    setParty(!busy && sent.length > 0);
  }
  useEffect(() => {
    if (party) play("done");
  }, [party]);

  const parts = [
    { count: sent.length, colour: "bg-keep" },
    { count: needsYou.length, colour: "bg-sun" },
    { count: failed.length, colour: "bg-post" },
  ];

  return (
    <>
      {party && <Burst />}
      <Heading
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="line" onClick={() => setView("list")}>
              <ArrowLeft aria-hidden /> Back
            </Button>
            <Button variant="paper" onClick={() => setView("left")}>
              <MailX aria-hidden /> Track them
            </Button>
          </div>
        }
      >
        {title}
      </Heading>
      <p role="status" className="sr-only">
        {busy
          ? `${sending.length} to go`
          : `${sent.length} sent, ${needsYou.length} need you, ${failed.length} failed`}
      </p>

      <section aria-label="This time" className="mb-8 shrink-0 overflow-hidden panes:mb-6 rounded-lg bg-card text-card-foreground">
        <div aria-hidden className={cn("airmail h-3", busy && "airmail-moving")} />
        <div className="flex flex-wrap items-end gap-x-10 gap-y-4 p-4 sm:p-5">
          <p>
            <span className="display block text-5xl tabular-nums sm:text-6xl">
              <Count value={sent.length} />
              <span className="text-3xl text-muted-foreground"> / {number(mine.length)}</span>
            </span>
            <span className="font-semibold">{mine.length === 1 ? "request sent" : "requests sent"}</span>
          </p>
          {fewer > 0 && (
            <p>
              <span className="display block text-4xl tabular-nums">
                {"\u2212"}
                <Count value={fewer} />
              </span>
              <span className="font-semibold">emails a month, if they all listen</span>
            </p>
          )}
        </div>
        <div aria-hidden className="flex h-3 bg-muted">
          {parts.map(({ count, colour }) => (
            <span
              key={colour}
              className={cn("transition-[width] duration-500", colour)}
              style={{ width: `${mine.length ? (count / mine.length) * 100 : 0}%` }}
            />
          ))}
        </div>
      </section>

      <ScrollArea name="done">
        <JobGroup title="Needs you" jobs={needsYou} />
        <JobGroup
          title="Failed"
          jobs={failed}
          action={
            failed.length > 1 && (
              <Button variant="paper" onClick={() => retry(failed.map((job) => job.list.id))}>
                <RotateCcw aria-hidden /> Retry all
              </Button>
            )
          }
        />
        <JobGroup title="Sending" jobs={sending} />
        <JobGroup title="Request sent" jobs={sent} tracked={tracked} />
      </ScrollArea>
    </>
  );
}
