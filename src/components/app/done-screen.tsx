"use client";

import { ArrowLeft, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Heading } from "./heading";
import { JobGroup } from "./job-card";
import { useLeave, type Job } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { AccountMenu } from "./site-chrome";
import { ResultsCard } from "./totals-card";
import { useTracking } from "./use-tracking";

/** What happened to the requests just confirmed. */
export function DoneScreen() {
  const { jobs, batch, retry } = useLeave();
  const { setView } = usePicks();
  const tracked = useTracking();
  const mine = [...jobs.values()].filter((job) => job.batch === batch);
  const by = (status: Job["status"]) => mine.filter((job) => job.status === status);
  const [sending, sent, needsYou, failed] = [by("sending"), by("sent"), by("needs-you"), by("failed")];
  const title =
    sending.length > 0
      ? "Sending your requests"
      : needsYou.length > 0
        ? "Almost done"
        : failed.length === mine.length
          ? "That didn't work"
          : "All done";

  return (
    <>
      <Heading
        actions={
          <>
            <Button size="tall" variant="outline" onClick={() => setView("list")}>
              <ArrowLeft aria-hidden /> Back
            </Button>
            <AccountMenu />
          </>
        }
      >
        {title}
      </Heading>
      <p role="status" className="sr-only">
        {sending.length > 0
          ? `${sending.length} to go`
          : `${sent.length} sent, ${needsYou.length} need you, ${failed.length} failed`}
      </p>
      <ResultsCard stages={tracked.stages} className="mb-6" />
      <JobGroup title="Needs you" jobs={needsYou} />
      <JobGroup
        title="Failed"
        jobs={failed}
        action={
          failed.length > 1 && (
            <Button size="tall" variant="outline" onClick={() => retry(failed.map((job) => job.list.id))}>
              <RotateCcw aria-hidden /> Retry all
            </Button>
          )
        }
      />
      <JobGroup title="Sending" jobs={sending} />
      <JobGroup title="Request sent" jobs={sent} tracked={tracked} />
    </>
  );
}
