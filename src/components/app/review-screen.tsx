"use client";

import { ArrowLeft, Hand, MailMinus, Send, X } from "lucide-react";
import { startTransition } from "react";

import { Button } from "@/components/ui/button";
import { NO_PICKS, toggleList } from "@/lib/picks";
import { play } from "@/lib/sound";
import { canLeave, type MailingList, type Subscription } from "@/lib/subscriptions";
import { Heading } from "./heading";
import { useLeave } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { MiniStamp } from "./stamp";
import { number, plural, SpamWarning } from "./subscription-details";

interface Chosen {
  item: Subscription;
  lists: MailingList[];
}

export function ReviewScreen({ subscriptions }: { subscriptions: Subscription[] }) {
  const { picks, update, setView } = usePicks();
  const { start } = useLeave();

  const chosen: Chosen[] = subscriptions
    .map((item) => ({
      item,
      lists: item.lists.filter((list) => canLeave(list) && picks.selected.has(list.id)),
    }))
    .filter(({ lists }) => lists.length > 0);

  const pick = (wanted: (list: MailingList) => boolean) =>
    chosen
      .map(({ item, lists }) => ({ item, lists: lists.filter(wanted) }))
      .filter(({ lists }) => lists.length > 0);
  const automatic = pick((list) => list.method.kind === "one-click");
  const manual = pick((list) => list.method.kind !== "one-click");
  const fewer = Math.round(chosen.reduce((sum, { lists }) => sum + lists.reduce((n, list) => n + list.perMonth, 0), 0));

  const confirm = () => {
    play("post");
    start(chosen);
    // Together, so an emptied list never shows on the way. Back then skips it too.
    startTransition(() => {
      update((p) => ({ ...p, selected: NO_PICKS.selected }));
      setView("done", { replace: true });
    });
  };

  const back = (
    <Button variant="line" onClick={() => setView("list")}>
      <ArrowLeft aria-hidden /> Back
    </Button>
  );
  if (chosen.length === 0) {
    return (
      <>
        <Heading>Nothing selected</Heading>
        <div>{back}</div>
      </>
    );
  }

  return (
    <>
      <Heading>Unsubscribe from {plural(chosen.length, "sender")}?</Heading>
      <div className="grid flex-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          <Group title="Sent for you" chosen={automatic} />
          <Group title="You finish these" chosen={manual} />
        </div>
        {/* The envelope everything goes out in. On a phone only the buttons stay in view. */}
        <section
          aria-label="Summary"
          className="overflow-hidden rounded-lg bg-card text-card-foreground shadow-[0_6px_20px_rgb(6_14_48/0.4)] max-lg:sticky max-lg:bottom-3 max-lg:z-10 lg:sticky lg:top-22"
        >
          <div aria-hidden className="airmail h-3" />
          <div className="grid gap-4 p-5 max-lg:p-3">
            {fewer >= 1 && (
              <p className="max-lg:hidden">
                <span className="font-semibold">About</span>
                <span className="display my-1 block text-8xl tabular-nums">{number(fewer)}</span>
                <span className="font-semibold">fewer emails a month</span>
              </p>
            )}
            <ul className="space-y-1.5 font-semibold max-lg:hidden">
              {automatic.length > 0 && (
                <li className="flex items-center gap-2">
                  <Send aria-hidden className="size-4.5" /> {plural(automatic.length, "sender")} asked for you
                </li>
              )}
              {manual.length > 0 && (
                <li className="flex items-center gap-2">
                  <Hand aria-hidden className="size-4.5" /> {number(manual.length)} on their website or by email
                </li>
              )}
            </ul>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setView("list")}>
                <ArrowLeft aria-hidden /> Back
              </Button>
              <Button variant="leave" className="flex-1" onClick={confirm}>
                <MailMinus aria-hidden /> {automatic.length > 0 ? "Unsubscribe" : "Show me the links"}
              </Button>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

function Group({ title, chosen }: { title: string; chosen: Chosen[] }) {
  const { update } = usePicks();
  if (chosen.length === 0) return null;
  return (
    <section className="mb-7">
      <h2 className="display text-3xl">
        {title} <span className="tabular-nums">({chosen.length})</span>
      </h2>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] items-start gap-3">
        {chosen.map(({ item, lists }) => (
          <li key={item.key} className="rounded-lg bg-card p-3 text-card-foreground">
            <div className="flex items-center gap-3">
              <span className="size-16 shrink-0">
                <MiniStamp name={item.name} senderKey={item.key} spam={item.spam} category={item.category} />
              </span>
              <div className="min-w-0">
                <p className="text-lg leading-tight font-extrabold break-words">{item.name}</p>
                <p className="text-sm text-muted-foreground">
                  {plural(lists.reduce((sum, list) => sum + list.count, 0), "email")} so far
                </p>
              </div>
            </div>
            {item.keepReason && (
              <p className="mt-2 text-sm font-semibold text-destructive">Are you sure? {item.keepReason}.</p>
            )}
            {item.spam && (
              <div className="mt-2">
                <SpamWarning reason={item.spam} />
              </div>
            )}
            <ul className="mt-1 divide-y">
              {lists.map((list) => (
                <li key={list.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 break-all text-muted-foreground">
                    {list.title && <span className="break-words">{list.title}, </span>}
                    {list.address}
                    {list.keepReason && !item.keepReason && (
                      <span className="block font-semibold text-destructive">{list.keepReason}</span>
                    )}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Don't leave ${item.name}, ${list.address}`}
                    onClick={() => {
                      play("lift");
                      update((p) => toggleList(p, item, list.id));
                    }}
                  >
                    <X aria-hidden />
                  </Button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
