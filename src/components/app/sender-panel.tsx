"use client";

import { Check, CircleMinus, ExternalLink as ExternalIcon, Heart, X } from "lucide-react";
import { useEffect, useRef } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { selectionOf, setKept, setSelected, toggleList } from "@/lib/picks";
import { canLeave, isFullyLeft, leavable, weeklyCounts, type Subscription } from "@/lib/subscriptions";
import { METHOD_LABELS } from "@/lib/unsubscribe";
import { cn } from "@/lib/utils";
import { usePicks } from "./pick-provider";
import { Checkbox } from "./sender-card";
import { logoDomain, SenderLogo } from "./sender-logo";
import { useSession } from "./session-provider";
import { formatDate, number, plural, SpamWarning, verdict } from "./subscription-details";

const LATEST = 4;

/** Opens a Gmail search for everything from this sender, in the right account. */
export function gmailSearch(account: string, key: string): string {
  return `https://mail.google.com/mail/u/${encodeURIComponent(account)}/#search/${encodeURIComponent(`from:(${key})`)}`;
}

function WeeklyChart({ item }: { item: Subscription }) {
  const weeks = weeklyCounts(item.emails);
  const most = Math.max(...weeks, 1);
  const when = (i: number) => (i === 11 ? "this week" : i === 10 ? "last week" : `${11 - i} weeks ago`);
  return (
    <section>
      <h3 className="text-sm font-semibold">Emails per week</h3>
      <div
        role="img"
        aria-label={`Emails per week over 12 weeks, oldest first: ${weeks.join(", ")}`}
        className="mt-2 flex h-20 items-end gap-1"
      >
        {weeks.map((count, i) => (
          <span key={i} title={`${plural(count, "email")}, ${when(i)}`} className="flex h-full flex-1 items-end">
            <span
              className="w-full rounded-t bg-bar"
              style={{ height: count ? `${Math.max((count / most) * 100, 4)}%` : 0 }}
            />
          </span>
        ))}
      </div>
      <p aria-hidden className="mt-1 flex justify-between text-xs text-muted-foreground">
        <span>12 weeks ago</span>
        <span>Now</span>
      </p>
    </section>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="truncate text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

export function SenderPanel({
  item,
  opened,
  onClose,
}: {
  item: Subscription;
  /** The user asked for it. Small screens show it only then, over the list. */
  opened: boolean;
  onClose: () => void;
}) {
  const { picks, update } = usePicks();
  const { state } = useSession();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (opened) heading.current?.focus({ preventScroll: true });
  }, [opened, item.key]);

  const selection = selectionOf(picks, item);
  const kept = picks.kept.has(item.key);
  const left = isFullyLeft(item);
  const latest = [...item.emails].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, LATEST);

  return (
    <aside
      aria-label="Sender details"
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className={cn(
        "flex flex-col gap-5 bg-card p-5 lg:sticky lg:top-5 lg:max-h-[calc(100dvh-7rem)] lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:rounded-3xl xl:w-88",
        "max-lg:fixed max-lg:inset-x-0 max-lg:top-16 max-lg:bottom-0 max-lg:z-40 max-lg:overflow-y-auto max-lg:rounded-t-3xl max-lg:shadow-[0_0_0_100vmax_rgb(0_0_0/0.3)]",
        !opened && "max-lg:hidden",
      )}
    >
      <div className="flex items-center gap-3">
        <SenderLogo
          name={item.name}
          domain={logoDomain(item.key, item.spam)}
          category={item.category}
          className="size-13 rounded-2xl text-lg"
        />
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} className="text-xl font-bold break-words outline-none">
            {item.name}
          </h2>
          <p className="text-sm text-muted-foreground">{left ? "Unsubscribed" : verdict(item)}</p>
        </div>
        <Button variant="ghost" className="size-11 lg:hidden" aria-label="Close details" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      {item.spam && <SpamWarning reason={item.spam} />}

      <dl className="grid grid-cols-3 gap-2 ">
        <Stat value={item.perMonth < 1 ? "<1" : `~${number(Math.round(item.perMonth))}`} label="a month" />
        <Stat value={`${item.unreadPercent}%`} label="unread" />
        <Stat value={formatDate(item.lastReceived)} label="last email" />
      </dl>

      <div className="flex flex-wrap gap-2">
        {!left && (
          <>
            <Button
              size="tall"
              aria-pressed={selection !== "none"}
              disabled={leavable(item).length === 0}
              onClick={() => update((p) => setSelected(p, [item], selectionOf(p, item) !== "all"))}
            >
              {selection === "all" ? <Check aria-hidden /> : <CircleMinus aria-hidden />}
              {selection === "all" ? "Selected" : "Select"}
            </Button>
            <Button
              size="tall"
              variant="secondary"
              aria-pressed={kept}
              onClick={() => update((p) => setKept(p, item, !p.kept.has(item.key)))}
            >
              <Heart aria-hidden className={cn(kept && "fill-current")} />
              {kept ? "Keeping" : "Keep"}
            </Button>
          </>
        )}
        {state.status === "connected" && (
          <a
            href={gmailSearch(state.account.emailAddress, item.key)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "secondary", size: "tall" })}
          >
            <ExternalIcon aria-hidden /> See in Gmail
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>

      <WeeklyChart item={item} />

      <section>
        <h3 className="text-sm font-semibold">Latest emails</h3>
        <ul className="mt-1 divide-y">
          {latest.map((email) => (
            <li key={email.id} className="flex gap-3 py-2">
              <span className={cn("min-w-0 flex-1 truncate", email.unread && "font-bold")} title={email.subject}>
                {email.subject || "No subject"}
                {email.unread && <span className="sr-only"> (unread)</span>}
              </span>
              <span className="shrink-0 text-sm text-muted-foreground">{formatDate(email.date)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="text-sm font-semibold">{plural(item.lists.length, "mailing list")}</h3>
        <ul className="mt-1 divide-y">
          {item.lists.map((list) => (
            <li key={list.id}>
              <label className="flex min-h-11 items-center gap-3 py-2">
                {item.lists.length > 1 && (
                  <Checkbox
                    aria-label={`Select ${list.title ?? list.address}`}
                    checked={picks.selected.has(list.id)}
                    disabled={!canLeave(list)}
                    onChange={() => update((p) => toggleList(p, item, list.id))}
                  />
                )}
                <span className="min-w-0 flex-1 text-sm">
                  {list.title && <span className="block break-words">{list.title}</span>}
                  <span className="block break-all">{list.address}</span>
                  <span className="block text-muted-foreground">
                    {plural(list.count, "email")} · {list.left ? "Unsubscribed" : METHOD_LABELS[list.method.kind]}
                    {list.keepReason && ` · ${list.keepReason}`}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
