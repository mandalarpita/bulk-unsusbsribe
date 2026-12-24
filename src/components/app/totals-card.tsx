"use client";

import { Trash2 } from "lucide-react";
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
    { label: "Stopped", value: count("stopped"), tile: "bg-sage", note: fewer > 0 && `~${number(fewer)} fewer emails a month` },
    { label: "Waiting", value: count("waiting"), tile: "bg-sky" },
    { label: "Still emailing", value: count("still"), tile: "bg-butter" },
  ];

  return (
    <section aria-label="Your results" className={className}>
      <dl className="grid grid-cols-3 gap-3">
        {tiles.map(({ label, value, tile, note }) => (
          <div key={label} className={cn("rounded-2xl px-4 py-3 text-on-tile", tile)}>
            <dt>{label}</dt>
            <dd className="text-3xl leading-tight font-semibold tabular-nums">{number(value)}</dd>
            {note && <dd className="text-sm">{note}</dd>}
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
    <section aria-label="All time" className="mt-auto flex flex-wrap items-center gap-x-3 text-muted-foreground">
      <p>All time: {plural(totals.sendersLeft, "sender")} asked to stop</p>
      <Button size="tall" variant="ghost" onClick={clearTotals}>
        <Trash2 aria-hidden /> Clear my stats
      </Button>
    </section>
  );
}
