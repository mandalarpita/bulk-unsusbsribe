import { TriangleAlert } from "lucide-react";

import type { Level, Subscription } from "@/lib/subscriptions";

export const LEVEL_LABELS: Record<Level, string> = {
  low: "Low interaction",
  medium: "Medium interaction",
  high: "High interaction",
};

export const number = (n: number) => n.toLocaleString("en");
export const plural = (n: number, word: string) => `${number(n)} ${word}${n === 1 ? "" : "s"}`;

export function formatDate(date: number | null): string {
  if (date === null) return "unknown";
  const thisYear = new Date(date).getFullYear() === new Date().getFullYear();
  return new Date(date).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: thisYear ? undefined : "numeric",
  });
}

const DAY = 86_400_000;

/** "later today", "tomorrow" or "by Jan 3". */
export function formatBy(date: number): string {
  const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(date) - midnight(Date.now())) / DAY);
  if (days <= 0) return "later today";
  return days === 1 ? "tomorrow" : `by ${formatDate(date)}`;
}

export function formatSpan(ms: number): string {
  return ms < 2 * DAY ? plural(Math.floor(ms / (DAY / 24)), "hour") : plural(Math.floor(ms / DAY), "day");
}

/** One short line on what we make of a sender. */
export function verdict(item: Subscription): string {
  if (item.spam) return "Possible spam";
  if (item.keepReason) return item.keepReason;
  if (item.leaveReason) return "Suggested to leave";
  return LEVEL_LABELS[item.level];
}

export function SpamWarning({ reason }: { reason: string }) {
  return (
    <p className="flex gap-1.5 text-sm text-destructive">
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        May be spam: {reason[0].toLowerCase() + reason.slice(1)}. It&rsquo;s safer to report it in Gmail than to
        unsubscribe.
      </span>
    </p>
  );
}
