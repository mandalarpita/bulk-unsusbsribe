"use client";

import { ArrowLeft } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import type { Stage } from "@/lib/tracking";
import { Heading } from "./heading";
import { JobGroup } from "./job-card";
import { useLeave } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { NextBatch } from "./scan-progress";
import { useScan } from "./scan-provider";
import { ScrollArea } from "./scroll-area";
import { AllTime, ResultsCard } from "./totals-card";
import { useTracking } from "./use-tracking";

/** Every sender asked so far, and whether they stopped. */
export function LeftScreen() {
  const { scan } = useScan();
  const { jobs, markStopped } = useLeave();
  const { setView } = usePicks();
  const tracked = useTracking();
  const { stages, newAddresses } = tracked;

  useEffect(() => {
    const newly = [...stages].flatMap(([id, stage]) => {
      if (stage.name !== "stopped") return [];
      const job = jobs.get(id);
      return job && (!job.stopped || (job.quietSince ?? stage.since) < stage.since) ? [{ id, since: stage.since }] : [];
    });
    if (newly.length > 0) markStopped(newly);
  }, [stages, jobs, markStopped]);

  // Cards with a new address to look at come first in their group.
  const flagged = (id: string) => Number(newAddresses.has(id));
  const all = [...jobs.values()].sort((a, b) => flagged(b.list.id) - flagged(a.list.id) || b.at - a.at);
  const at = (name: Stage["name"]) => all.filter((job) => stages.get(job.list.id)?.name === name);
  // The soonest answer first.
  const answerAt = (id: string) => {
    const stage = stages.get(id);
    return stage?.name === "waiting" ? stage.by : 0;
  };
  const waiting = at("waiting").sort(
    (a, b) => flagged(b.list.id) - flagged(a.list.id) || answerAt(a.list.id) - answerAt(b.list.id),
  );

  return (
    <>
      <Heading>Unsubscribed</Heading>
      <ResultsCard stages={stages} className="mb-8 panes:mb-6" />
      <ScrollArea name="left">
        {all.length === 0 ? (
          <div className="m-auto text-center">
            <p className="display text-2xl">You haven&rsquo;t left anyone yet</p>
            <Button className="mt-5" onClick={() => setView("list")}>
              <ArrowLeft aria-hidden /> See subscriptions
            </Button>
          </div>
        ) : (
          <>
            <JobGroup title="Still emailing" jobs={at("still")} tracked={tracked} />
            <JobGroup title="Needs you" jobs={all.filter((job) => job.status === "needs-you")} />
            <JobGroup title="Failed" jobs={all.filter((job) => job.status === "failed")} />
            <JobGroup title="Sending" jobs={all.filter((job) => job.status === "sending")} />
            <JobGroup
              title="Waiting"
              jobs={waiting}
              tracked={tracked}
              action={
                scan.status === "scanning" ? (
                  <p>{scan.paused ? "Check stopped" : "Checking your mailbox…"}</p>
                ) : (
                  <NextBatch />
                )
              }
            />
            <JobGroup title="Stopped" jobs={at("stopped")} tracked={tracked} />
          </>
        )}
        <AllTime />
      </ScrollArea>
    </>
  );
}
