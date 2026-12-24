"use client";

import { useMemo } from "react";

import type { EmailRecord } from "@/lib/gmail/scan";
import { findSubscriptions } from "@/lib/subscriptions";
import { useLeave } from "./leave-provider";

export function useSubscriptions(records: EmailRecord[], wroteTo: ReadonlySet<string>) {
  const { jobs } = useLeave();
  const left = useMemo(
    () => new Set([...jobs.values()].filter((job) => job.status === "sent").map((job) => job.list.id)),
    [jobs],
  );
  return useMemo(() => findSubscriptions(records, wroteTo, left), [records, wroteTo, left]);
}
