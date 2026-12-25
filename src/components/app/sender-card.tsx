"use client";

import { Heart, ReceiptText } from "lucide-react";
import { memo, useEffect, useRef, type CSSProperties, type PointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { selectionOf, setSelected, type Picks } from "@/lib/picks";
import { CATEGORY_LABELS } from "@/lib/rules";
import { play } from "@/lib/sound";
import { describePace, isFullyLeft, leavable, type Subscription } from "@/lib/subscriptions";
import type { Box } from "@/lib/mosaic";
import { cn } from "@/lib/utils";
import { logoDomain, SenderLogo } from "./sender-logo";
import { artOf, Postmark } from "./stamp";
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
      className={cn("checkbox size-6 shrink-0", className)}
      {...props}
    />
  );
}

const MAX_TILT = 5;

function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  const { style } = event.currentTarget;
  style.setProperty("--tilt-y", `${(((event.clientX - left) / width - 0.5) * MAX_TILT * 2).toFixed(1)}deg`);
  style.setProperty("--tilt-x", `${((0.5 - (event.clientY - top) / height) * MAX_TILT).toFixed(1)}deg`);
}

/** One sender, as a postage stamp. What it costs you is printed in the corner. */
export const SenderCard = memo(function SenderCard({
  item,
  picks,
  update,
  open,
  onOpen,
  x,
  y,
  width,
  height,
  order,
}: {
  item: Subscription;
  picks: Picks;
  update: (change: (picks: Picks) => Picks) => void;
  open: boolean;
  onOpen: (key: string) => void;
  /** Its place in the list, so "Select all" stamps them one after another. */
  order: number;
} & Box) {
  const selection = selectionOf(picks, item);
  const canLeave = leavable(item).length > 0;
  const kept = picks.kept.has(item.key);
  const status = isFullyLeft(item) ? "Unsubscribed" : kept ? "Keeping" : canLeave ? verdict(item) : "No unsubscribe link";
  const heart = kept || (canLeave && item.keepReason !== null);
  // Everything printed on the stamp grows with it.
  const scale = Math.min(height, Math.sqrt(width * height));
  const digits = Math.min(80, scale * 0.18);
  const logo = Math.min(88, scale * 0.2);
  const big = width >= 300 && height >= 400;
  const mark = big ? "right-[14%] bottom-[30%] w-60 max-w-[76%]" : "right-0 bottom-0 w-32 max-w-[76%]";
  const wait: CSSProperties = { animationDelay: `${Math.min(order, 40) * 22}ms` };

  return (
    <li className="absolute flex" style={{ left: x, top: y, width, height }}>
      <div
        className={cn("stamp tilt flex min-w-0 flex-1 flex-col p-[11px]", open && "-translate-y-1")}
        onPointerMove={tilt}
      >
        {/* A label, so a click anywhere on it selects the sender. */}
        <label className={cn("flex flex-1 flex-col", canLeave && "cursor-pointer")}>
          <span className={cn("relative block flex-1 overflow-hidden", artOf(item.category))}>
            <span className="absolute top-2 left-2.5 flex items-baseline gap-1">
              <span className="display tabular-nums" style={{ fontSize: digits }}>
                {number(item.emails.length)}
              </span>
              <span className="text-sm font-medium">{item.emails.length === 1 ? "email" : "emails"}</span>
            </span>
            {big && (
              <span className="absolute left-3 font-medium" style={{ top: digits + 20 }}>
                About {describePace(item.perMonth)}
              </span>
            )}
            <SenderLogo
              name={item.name}
              domain={logoDomain(item.key, item.spam)}
              category={item.category}
              size={logo}
              className={cn("absolute", big ? "right-4 bottom-4" : "bottom-2.5 left-3")}
            />
            <Checkbox
              aria-label={`Select ${item.name}`}
              checked={selection === "all"}
              partly={selection === "some"}
              disabled={!canLeave}
              className="absolute top-2.5 right-2.5"
              onChange={() => {
                play(selection === "all" ? "lift" : "stamp");
                update((p) => setSelected(p, [item], selectionOf(p, item) !== "all"));
              }}
            />
            {selection !== "none" && (
              <Postmark
                word={selection === "all" ? "LEAVING" : "PARTLY"}
                className={cn("thump absolute", mark)}
                style={wait}
              />
            )}
            {selection === "none" && kept && (
              <Postmark
                word="KEEP"
                tone="keep"
                className={cn("thump absolute", mark)}
              />
            )}
          </span>
          <span className="flex items-baseline justify-between gap-2 pt-2">
            <span className={cn("truncate font-semibold", scale >= 290 && "text-lg", big && "text-xl")} title={item.name}>
              {item.name}
            </span>
          </span>
          <span className="flex justify-between gap-2 text-sm tabular-nums">
            <span className="truncate">{CATEGORY_LABELS[item.category]}</span>
            <span className="shrink-0">{item.unreadPercent}% unread</span>
          </span>
        </label>
        <div className="-mb-1.5 flex items-center text-sm">
          <span
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1 font-semibold",
              item.spam && "text-post-ink",
              !item.spam && heart && "text-keep-ink",
            )}
            title={status}
          >
            {heart && <Heart aria-hidden className="size-3.5 shrink-0 fill-current" />}
            <span className="truncate">{status}</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2.5"
            aria-pressed={open}
            title="Details"
            data-details={item.key}
            onClick={() => onOpen(item.key)}
          >
            <ReceiptText aria-hidden />
            <span className="sr-only">Details for {item.name}</span>
          </Button>
        </div>
      </div>
    </li>
  );
});
