"use client";

import { ExternalLink as ExternalIcon, Heart, MailMinus, Undo2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { selectionOf, setKept, setSelected, toggleList } from "@/lib/picks";
import { play } from "@/lib/sound";
import { canLeave, isFullyLeft, leavable, weeklyCounts, type Subscription } from "@/lib/subscriptions";
import { METHOD_LABELS } from "@/lib/unsubscribe";
import { cn } from "@/lib/utils";
import { usePicks } from "./pick-provider";
import { Checkbox } from "./sender-card";
import { useSession } from "./session-provider";
import { MiniStamp } from "./stamp";
import { formatDate, number, plural, SpamWarning, verdict } from "./subscription-details";

const LATEST = 4;

/** Opens a Gmail search for everything from this sender, in the right account. */
export function gmailSearch(account: string, key: string): string {
  return `https://mail.google.com/mail/u/${encodeURIComponent(account)}/#search/${encodeURIComponent(`from:(${key})`)}`;
}

function WeeklyChart({ item }: { item: Subscription }) {
  const [at, setAt] = useState<number | null>(null);
  const weeks = weeklyCounts(item.emails);
  const most = Math.max(...weeks, 1);
  const when = (i: number) => (i === 11 ? "this week" : i === 10 ? "last week" : `${11 - i} weeks ago`);
  return (
    <section>
      <h3 className="flex justify-between gap-3 font-bold">
        Emails per week
        <span aria-hidden className="font-medium text-muted-foreground tabular-nums">
          {at !== null && `${plural(weeks[at], "email")}, ${when(at)}`}
        </span>
      </h3>
      <div
        role="img"
        aria-label={`Emails per week over 12 weeks, oldest first: ${weeks.join(", ")}`}
        className="mt-2 flex h-24 items-end border-b-2 border-current"
        onPointerLeave={() => setAt(null)}
      >
        {weeks.map((count, i) => (
          <span key={i} className="flex h-full flex-1 items-end px-0.5" onPointerEnter={() => setAt(i)}>
            <span
              className="w-full transition-opacity"
              style={{
                height: count ? `${Math.max((count / most) * 100, 4)}%` : 0,
                background: `var(--${item.category})`,
                opacity: at === null || at === i ? 1 : 0.45,
              }}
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
      <dd className="display truncate text-4xl tabular-nums">{value}</dd>
    </div>
  );
}

/** Slides in over the table when a sender is opened. The table stays usable. */
export function SenderPanel({ item, onClose }: { item: Subscription; onClose: () => void }) {
  const { picks, update } = usePicks();
  const { state } = useSession();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [item.key]);

  const selection = selectionOf(picks, item);
  const kept = picks.kept.has(item.key);
  const left = isFullyLeft(item);
  const latest = [...item.emails].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, LATEST);

  return (
    <aside
      aria-label="Sender details"
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="slide-in fixed right-0 bottom-0 z-40 flex w-full flex-col gap-5 overflow-y-auto overscroll-contain bg-card px-6 pb-8 text-card-foreground shadow-[-8px_0_30px_rgb(6_14_48/0.4)] max-sm:top-24 max-sm:rounded-t-xl sm:top-16 sm:w-104"
    >
      <span aria-hidden className="airmail -mx-6 h-3 shrink-0" />
      <div className="flex items-center gap-4">
        <span className="size-20 shrink-0">
          <MiniStamp name={item.name} senderKey={item.key} spam={item.spam} category={item.category} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 ref={heading} tabIndex={-1} className="text-2xl leading-tight font-extrabold break-words outline-none!">
            {item.name}
          </h2>
          <p className="text-muted-foreground">{left ? "Unsubscribed" : verdict(item)}</p>
        </div>
        <Button variant="ghost" size="icon" className="-mr-2 self-start" aria-label="Close details" onClick={onClose}>
          <X aria-hidden />
        </Button>
      </div>
      {item.spam && <SpamWarning reason={item.spam} />}

      <dl className="grid grid-cols-3 gap-3">
        <Stat value={item.perMonth < 1 ? "<1" : `~${number(Math.round(item.perMonth))}`} label="a month" />
        <Stat value={`${item.unreadPercent}%`} label="unread" />
        <Stat value={formatDate(item.lastReceived)} label="last email" />
      </dl>

      <div className="flex flex-wrap gap-2">
        {!left && (
          <>
            <Button
              variant={selection === "all" ? "secondary" : "leave"}
              aria-pressed={selection !== "none"}
              disabled={leavable(item).length === 0}
              onClick={() => {
                play(selection === "all" ? "lift" : "stamp");
                update((p) => setSelected(p, [item], selectionOf(p, item) !== "all"));
              }}
            >
              {selection === "all" ? <Undo2 aria-hidden /> : <MailMinus aria-hidden />}
              {selection === "all" ? "Put back" : "Leave"}
            </Button>
            <Button
              variant="secondary"
              aria-pressed={kept}
              onClick={() => {
                play(kept ? "lift" : "keep");
                update((p) => setKept(p, item, !p.kept.has(item.key)));
              }}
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
            className={buttonVariants({ variant: "secondary" })}
          >
            <ExternalIcon aria-hidden /> See in Gmail
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </div>

      <WeeklyChart item={item} />

      <section>
        <h3 className="font-bold">Latest emails</h3>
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
        <h3 className="font-bold">{plural(item.lists.length, "mailing list")}</h3>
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
