"use client";

import { Heart, ReceiptText } from "lucide-react";
import { memo, useEffect, useRef, type CSSProperties, type PointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { selectionOf, setSelected, type Picks } from "@/lib/picks";
import { CATEGORY_LABELS } from "@/lib/rules";
import { play } from "@/lib/sound";
import { isFullyLeft, leavable, weeklyCounts, type Subscription } from "@/lib/subscriptions";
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

const MAX_TILT = 9;

function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  const { style } = event.currentTarget;
  style.setProperty("--tilt-y", `${(((event.clientX - left) / width - 0.5) * MAX_TILT * 2).toFixed(1)}deg`);
  style.setProperty("--tilt-x", `${((0.5 - (event.clientY - top) / height) * MAX_TILT).toFixed(1)}deg`);
}

/** The last 12 weeks, printed on the biggest stamps. */
function Weeks({ item }: { item: Subscription }) {
  const weeks = weeklyCounts(item.emails);
  const most = Math.max(...weeks, 1);
  return (
    <span aria-hidden className="absolute max-sm:hidden right-28 bottom-0 left-3 flex h-[42%] items-end gap-1">
      {weeks.map((count, i) => (
        <span key={i} className="flex-1 bg-ink" style={{ height: `${(count / most) * 100}%` }} />
      ))}
    </span>
  );
}

/** One sender, as a postage stamp. What it costs you is printed in the corner. */
export const SenderCard = memo(function SenderCard({
  item,
  picks,
  update,
  open,
  onOpen,
  big,
  order,
}: {
  item: Subscription;
  picks: Picks;
  update: (change: (picks: Picks) => Picks) => void;
  open: boolean;
  onOpen: (key: string) => void;
  big: boolean;
  /** Its place in the list, so "Select all" stamps them one after another. */
  order: number;
}) {
  const selection = selectionOf(picks, item);
  const canLeave = leavable(item).length > 0;
  const kept = picks.kept.has(item.key);
  const status = isFullyLeft(item) ? "Unsubscribed" : kept ? "Keeping" : verdict(item);
  const mark = cn("right-0 bottom-0 w-32 max-w-[76%]", big && "sm:right-[14%] sm:bottom-[30%] sm:w-60");
  const wait: CSSProperties = { animationDelay: `${Math.min(order, 40) * 22}ms` };

  return (
    <li className={cn("flex", big && "sm:col-span-2 sm:row-span-2")}>
      <div
        className={cn("stamp tilt flex min-w-0 flex-1 flex-col p-[11px]", open && "-translate-y-1")}
        onPointerMove={tilt}
      >
        {/* A label, so a click anywhere on it selects the sender. */}
        <label className={cn("flex flex-1 flex-col", canLeave && "cursor-pointer")}>
          <span className={cn("relative block min-h-28 flex-1 overflow-hidden", artOf(item.category))}>
            {big && <Weeks item={item} />}
            <span className="absolute top-2 left-2.5 flex items-baseline gap-1">
              <span className={cn("display tabular-nums", "text-[2.7rem]", big && "sm:text-8xl")}>
                {number(item.emails.length)}
              </span>
              <span className="text-sm font-bold">{item.emails.length === 1 ? "email" : "emails"}</span>
            </span>
            <SenderLogo
              name={item.name}
              domain={logoDomain(item.key, item.spam)}
              category={item.category}
              className={cn(
                "absolute bottom-2.5 left-3 size-11 shadow-[0_0_0_3px_#fff]",
                big && "sm:right-4 sm:bottom-4 sm:left-auto sm:size-20 sm:text-2xl",
              )}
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
          <span className="flex items-baseline justify-between gap-2 px-0.5 pt-2">
            <span className={cn("truncate font-extrabold", big && "sm:text-xl")} title={item.name}>
              {item.name}
            </span>
          </span>
          <span className="flex justify-between gap-2 px-0.5 text-sm tabular-nums">
            <span className="truncate">{CATEGORY_LABELS[item.category]}</span>
            <span className="shrink-0">{item.unreadPercent}% unread</span>
          </span>
        </label>
        <div className="-mb-1.5 flex items-center pl-0.5 text-sm">
          <span
            className={cn(
              "flex min-w-0 flex-1 items-center gap-1 font-semibold",
              item.spam && "text-[#b92614]",
              !item.spam && (kept || item.keepReason) && "text-[#08643f]",
            )}
            title={status}
          >
            {(kept || item.keepReason) && <Heart aria-hidden className="size-3.5 shrink-0 fill-current" />}
            <span className="truncate">{status}</span>
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2"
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
