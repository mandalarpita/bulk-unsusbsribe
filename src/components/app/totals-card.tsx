"use client";

import { Check, Hourglass, MailWarning, Trash2 } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { clearTotals, NO_TOTALS, readTotals, watchTotals } from "@/lib/totals";
import type { Stage } from "@/lib/tracking";
import { cn } from "@/lib/utils";
import { useLeave } from "./leave-provider";
import { number, plural } from "./subscription-details";

/** What the requests really led to. */
export function ResultsCard({ stages, className }: { stages: ReadonlyMap<string, Stage>; className?: string }) {
  const { jobs } = useLeave();
  if (stages.size === 0) return null;
  const all = [...stages];
  const count = (name: Stage["name"]) => all.filter(([, stage]) => stage.name === name).length;
  const fewer = Math.round(
    all.reduce((sum, [id, { name }]) => sum + (name === "stopped" ? (jobs.get(id)?.list.perMonth ?? 0) : 0), 0),
  );
  const tiles = [
    { label: "Stopped", icon: Check, value: count("stopped"), tile: "bg-keep text-white", note: fewer > 0 && `~${number(fewer)} fewer emails a month` },
    { label: "Waiting", icon: Hourglass, value: count("waiting"), tile: "bg-sun text-[#14204a]" },
    { label: "Still emailing", icon: MailWarning, value: count("still"), tile: "bg-post text-white" },
  ];

  return (
    <section aria-label="Your results" className={className}>
      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        {tiles.map(({ label, icon: Icon, value, tile, note }) => (
          <div key={label} className={cn("rounded-lg p-3 sm:px-5 sm:py-4", value > 0 ? tile : "bg-well text-white")}>
            <dt className="flex items-center gap-2 font-bold max-sm:text-sm">
              <Icon aria-hidden className="size-4.5 shrink-0 max-sm:hidden" /> {label}
            </dt>
            <dd className="display mt-1 text-6xl tabular-nums sm:text-8xl">{number(value)}</dd>
            {note && <dd className="text-sm font-semibold">{note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Kept after disconnecting, until cleared here. */
export function AllTime() {
  const totals = useSyncExternalStore(watchTotals, readTotals, () => NO_TOTALS);
  if (totals.requests === 0) return null;
  return (
    <section aria-label="All time" className="mt-auto flex flex-wrap items-center gap-x-3">
      <p>All time: {plural(totals.sendersLeft, "sender")} asked to stop</p>
      <Button variant="ghost" onClick={clearTotals}>
        <Trash2 aria-hidden /> Clear my stats
      </Button>
    </section>
  );
}
