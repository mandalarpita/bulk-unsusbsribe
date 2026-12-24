"use client";

import { MailOpen, Mail, MousePointerClick, EyeOff, type LucideIcon } from "lucide-react";
import { useMemo } from "react";

import type { FlowDot } from "@/lib/flow";
import type { Sender } from "@/lib/senders";
import { parseUnsubscribe } from "@/lib/unsubscribe";
import { cn } from "@/lib/utils";
import { Count } from "./counter";
import { logoDomain, SenderLogo } from "./sender-logo";
import { number, plural } from "./subscription-details";

const SHOWN = 18;

/** Senders that fit no other group. The newest pop in at the front during a scan. */
export function OtherSenders({ dots, live }: { dots: FlowDot[]; live: boolean }) {
  const emails = dots.reduce((sum, dot) => sum + dot.count, 0);
  const shown = (live ? [...dots].reverse() : [...dots].sort((a, b) => b.count - a.count)).slice(0, SHOWN);
  return (
    <section className="min-w-0 rounded-3xl bg-card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-xl font-semibold">{live ? "Coming into Other" : "What\u2019s in Other"}</h2>
        <p className="text-sm text-muted-foreground tabular-nums">
          {plural(emails, "email")} from {plural(dots.length, "sender")}
        </p>
      </div>
      {dots.length === 0 ? (
        <p className="mt-4 text-muted-foreground">Nothing yet</p>
      ) : (
        <ul className="mt-4 flex flex-wrap gap-2">
          {shown.map(({ key, name, count }) => (
            <li key={key} className="pop-in flex max-w-full items-center gap-2 rounded-full bg-muted py-1.5 pr-3.5 pl-1.5">
              <SenderLogo name={name} domain={logoDomain(key)} className="size-8 rounded-full text-xs" />
              <span className="truncate font-semibold">{name}</span>
              <Count value={count} className="text-muted-foreground" />
            </li>
          ))}
          {dots.length > SHOWN && (
            <li className="flex items-center px-2 text-muted-foreground">and {number(dots.length - SHOWN)} more</li>
          )}
        </ul>
      )}
    </section>
  );
}

function Kpi({ icon: Icon, label, value, note, tile }: {
  icon: LucideIcon;
  label: string;
  value: number;
  note?: string;
  tile: string;
}) {
  return (
    <div className={cn("rounded-2xl p-4 text-on-tile", tile)}>
      <dt className="flex items-center gap-2">
        <Icon aria-hidden className="size-4 shrink-0" /> {label}
      </dt>
      <dd className="mt-1 flex items-baseline gap-2">
        <Count value={value} className="text-3xl leading-none font-semibold" />
        {note && <span className="text-sm tabular-nums">{note}</span>}
      </dd>
    </div>
  );
}

/** Whether the mail gets read, and how easy it is to leave. */
export function ReadStats({ senders }: { senders: Sender[] }) {
  const { total, unread, never, oneClick } = useMemo(() => {
    let [total, unread, never, oneClick] = [0, 0, 0, 0];
    for (const sender of senders) {
      total += sender.emails.length;
      unread += sender.unread;
      if (sender.unread === sender.emails.length) never++;
      const { listUnsubscribe, listUnsubscribePost } = sender.emails[0];
      if (parseUnsubscribe(listUnsubscribe, listUnsubscribePost).kind === "one-click") oneClick++;
    }
    return { total, unread, never, oneClick };
  }, [senders]);
  const readShare = total ? Math.round(((total - unread) / total) * 100) : 0;

  return (
    <section className="min-w-0 rounded-3xl bg-card p-6">
      <h2 className="text-xl font-semibold">Do you read them?</h2>
      <div aria-hidden className="mt-4 flex h-3.5 gap-0.5 overflow-hidden rounded-full">
        <span className="bg-sage transition-[width] duration-1000 ease-linear" style={{ width: `${readShare}%` }} />
        <span className="flex-1 bg-butter" />
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2.5">
        <Kpi icon={MailOpen} label="Read" value={total - unread} note={`${readShare}%`} tile="bg-sage" />
        <Kpi icon={Mail} label="Not read" value={unread} note={`${total ? 100 - readShare : 0}%`} tile="bg-butter" />
        <Kpi icon={EyeOff} label="Senders never read" value={never} tile="bg-lilac" />
        <Kpi icon={MousePointerClick} label="Leave in one click" value={oneClick} tile="bg-sky" />
      </dl>
    </section>
  );
}
