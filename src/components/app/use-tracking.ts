"use client";

import { useMemo } from "react";

import { trackRequests } from "@/lib/tracking";
import { useLeave } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { useScan } from "./scan-provider";
import { useSubscriptions } from "./use-subscriptions";

/** Where every accepted request stands, from the emails checked so far. */
export function useTracking() {
  const { records, wroteTo, covered } = useScan().scan;
  const { jobs } = useLeave();
  const { kept } = usePicks().picks;
  const subscriptions = useSubscriptions(records, wroteTo);
  return useMemo(() => {
    const sent = [...jobs.values()].filter((job) => job.status === "sent");
    const tracked = trackRequests(sent, new Set(jobs.keys()), subscriptions, covered);
    // "Keep" means the new address is welcome.
    for (const [id, { item }] of tracked.newAddresses) if (kept.has(item.key)) tracked.newAddresses.delete(id);
    return tracked;
  }, [jobs, subscriptions, covered, kept]);
}
