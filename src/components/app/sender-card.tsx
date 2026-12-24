"use client";

import { memo, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";
import { selectionOf, setSelected, type Picks } from "@/lib/picks";
import { CATEGORY_LABELS } from "@/lib/rules";
import { isFullyLeft, leavable, type Subscription } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";
import { logoDomain, SenderLogo } from "./sender-logo";
import { number, verdict } from "./subscription-details";

export function Checkbox({
  checked,
  partly = false,
  className,
  ...props
}: { checked: boolean; partly?: boolean } & Omit<React.ComponentProps<"input">, "type" | "checked" | "ref">) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current!.indeterminate = partly;
  }, [partly]);
  return (
    <input
      ref={input}
      type="checkbox"
      checked={checked}
      className={cn("checkbox size-5 shrink-0", className)}
      {...props}
    />
  );
}

export const SenderCard = memo(function SenderCard({
  item,
  picks,
  update,
  open,
  onOpen,
}: {
  item: Subscription;
  picks: Picks;
  update: (change: (picks: Picks) => Picks) => void;
  open: boolean;
  onOpen: (key: string) => void;
}) {
  const selection = selectionOf(picks, item);
  const canLeave = leavable(item).length > 0;
  const status = isFullyLeft(item) ? "Unsubscribed" : picks.kept.has(item.key) ? "Keeping" : verdict(item);

  return (
    <li
      className={cn(
        "flex flex-col rounded-2xl border bg-card",
        selection !== "none" ? "border-picked-edge bg-picked" : open ? "border-border" : "border-transparent",
      )}
    >
      {/* A label, so a click anywhere on it selects the sender. */}
      <label className={cn("flex flex-1 flex-col gap-3 px-4 pt-3.5", canLeave && "cursor-pointer")}>
        <span className="flex items-center gap-3">
          <SenderLogo name={item.name} domain={logoDomain(item.key, item.spam)} category={item.category} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-bold" title={item.name}>
              {item.name}
            </span>
            <span className="block text-sm text-muted-foreground">{CATEGORY_LABELS[item.category]}</span>
          </span>
          <Checkbox
            aria-label={`Select ${item.name}`}
            checked={selection === "all"}
            partly={selection === "some"}
            disabled={!canLeave}
            onChange={() => update((p) => setSelected(p, [item], selectionOf(p, item) !== "all"))}
          />
        </span>
        <span className="flex items-baseline gap-1.5 tabular-nums">
          <span className="text-2xl leading-none font-semibold">{number(item.emails.length)}</span>
          <span className="text-muted-foreground">{item.emails.length === 1 ? "email" : "emails"}</span>
          <span className="ml-auto">{item.unreadPercent}% unread</span>
        </span>
        <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-bar" style={{ width: `${item.unreadPercent}%` }} />
        </span>
      </label>
      <div className="flex items-center gap-2 pr-1.5 pl-4 text-sm">
        <span className={cn("min-w-0 flex-1 truncate", item.spam && "text-destructive")} title={status}>
          {status}
        </span>
        <Button
          variant="ghost"
          className="h-11 px-3 text-sm"
          aria-pressed={open}
          onClick={() => onOpen(item.key)}
        >
          Details<span className="sr-only"> for {item.name}</span>
        </Button>
      </div>
    </li>
  );
});
