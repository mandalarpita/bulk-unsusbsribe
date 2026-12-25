"use client";

import { toCsv } from "@/lib/export";
import { findSubscriptions } from "@/lib/subscriptions";
import { trackRequests } from "@/lib/tracking";
import { useLeave } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { useScan } from "./scan-provider";

/** Saves everything the app knows as a spreadsheet. Null when there's nothing yet. */
export function useDownload(): (() => void) | null {
  const { records, wroteTo, covered } = useScan().scan;
  const { jobs } = useLeave();
  const { picks } = usePicks();
  if (records.length === 0 && jobs.size === 0) return null;

  return () => {
    const sent = [...jobs.values()].filter((job) => job.status === "sent");
    const subscriptions = findSubscriptions(records, wroteTo, new Set(sent.map((job) => job.list.id)));
    const { stages } = trackRequests(sent, new Set(jobs.keys()), subscriptions, covered);
    const file = new Blob([toCsv(subscriptions, jobs, stages, picks)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "bulk-unsubscribe-data.csv";
    link.click();
    // Not straight away: some browsers are still reading it.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
}
