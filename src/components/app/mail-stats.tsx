"use client";

import { useMemo } from "react";

import type { Sender } from "@/lib/senders";
import { parseUnsubscribe } from "@/lib/unsubscribe";
import { Count } from "./counter";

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
  const ignored = total ? Math.round((unread / total) * 100) : 0;

  return (
    <section className="rounded-lg bg-sun p-5 text-[#14204a]">
      <h2 className="display text-4xl text-balance tabular-nums">
        <Count value={ignored} />% of it is unread
      </h2>
      <span aria-hidden className="mt-3 flex h-3 bg-white">
        <span className="bg-[#14204a] transition-[width] duration-1000 ease-linear" style={{ width: `${ignored}%` }} />
      </span>
      <dl className="mt-3 space-y-1 font-semibold">
        <div className="flex justify-between gap-3">
          <dt>Senders you never read</dt>
          <dd>
            <Count value={never} />
          </dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>Can be left in one click</dt>
          <dd>
            <Count value={oneClick} />
          </dd>
        </div>
      </dl>
    </section>
  );
}
