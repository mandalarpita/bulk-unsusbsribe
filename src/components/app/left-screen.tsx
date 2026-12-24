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
import { AccountMenu } from "./site-chrome";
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
    const newly = [...stages].filter(([id, { name }]) => name === "stopped" && !jobs.get(id)?.stopped);
    if (newly.length > 0) markStopped(newly.map(([id]) => id));
  }, [stages, jobs, markStopped]);

  // Cards with a new address to look at come first in their group.
  const flagged = (id: string) => Number(newAddresses.has(id));
  const all = [...jobs.values()].sort((a, b) => flagged(b.list.id) - flagged(a.list.id) || b.at - a.at);
  const at = (name: Stage["name"]) => all.filter((job) => stages.get(job.list.id)?.name === name);
  const due = [...stages.values()].some((stage) => stage.name === "waiting" && stage.due);

  return (
    <>
      <Heading actions={<AccountMenu />}>Unsubscribed</Heading>
      {all.length === 0 ? (
        <div className="m-auto text-center">
          <p className="text-lg font-semibold">You haven&rsquo;t left anyone yet</p>
          <Button size="tall" className="mt-4" onClick={() => setView("list")}>
            <ArrowLeft aria-hidden /> See subscriptions
          </Button>
        </div>
      ) : (
        <>
          <ResultsCard stages={stages} className="mb-6" />
          <JobGroup title="Still emailing" jobs={at("still")} tracked={tracked} />
          <JobGroup title="Needs you" jobs={all.filter((job) => job.status === "needs-you")} />
          <JobGroup title="Failed" jobs={all.filter((job) => job.status === "failed")} />
          <JobGroup title="Sending" jobs={all.filter((job) => job.status === "sending")} />
          <JobGroup
            title="Waiting"
            jobs={at("waiting")}
            tracked={tracked}
            action={
              due &&
              (scan.status === "scanning" ? (
                <p className="text-muted-foreground">{scan.paused ? "Check stopped" : "Checking your mailbox…"}</p>
              ) : (
                <NextBatch variant="secondary" />
              ))
            }
          />
          <JobGroup title="Stopped" jobs={at("stopped")} tracked={tracked} />
        </>
      )}
      <AllTime />
    </>
  );
}
