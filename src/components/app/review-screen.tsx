"use client";

import { ArrowLeft, MailMinus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { NO_PICKS, toggleList } from "@/lib/picks";
import { canLeave, type MailingList, type Subscription } from "@/lib/subscriptions";
import { Heading } from "./heading";
import { useLeave } from "./leave-provider";
import { usePicks } from "./pick-provider";
import { logoDomain, SenderLogo } from "./sender-logo";
import { AccountMenu } from "./site-chrome";
import { plural, SpamWarning } from "./subscription-details";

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

  const confirm = () => {
    start(chosen);
    update((p) => ({ ...p, selected: NO_PICKS.selected }));
    setView("done");
  };

  const back = (
    <Button size="tall" variant="outline" onClick={() => setView("list")}>
      <ArrowLeft aria-hidden /> Back
    </Button>
  );
  if (chosen.length === 0) {
    return (
      <>
        <Heading actions={<AccountMenu />}>Nothing selected</Heading>
        <div>{back}</div>
      </>
    );
  }

  return (
    <>
      <Heading actions={<AccountMenu />}>Unsubscribe from {plural(chosen.length, "sender")}?</Heading>
      <Group title="Sent for you" chosen={automatic} />
      <Group title="You'll finish these on the sender's page or by email" chosen={manual} />
      <div className="sticky bottom-3 mt-auto pt-5">
        <div className="flex flex-wrap items-center gap-2 rounded-3xl bg-card p-2.5 shadow-md">
          {back}
          <Button size="tall" className="ml-auto" onClick={confirm}>
            <MailMinus aria-hidden /> {automatic.length > 0 ? "Unsubscribe" : "Show me the links"}
          </Button>
        </div>
      </div>
    </>
  );
}

function Group({ title, chosen }: { title: string; chosen: Chosen[] }) {
  const { update } = usePicks();
  if (chosen.length === 0) return null;
  return (
    <section className="mb-7">
      <h2 className="text-lg font-semibold">
        {title} <span className="font-medium text-muted-foreground">({chosen.length})</span>
      </h2>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] items-start gap-3">
        {chosen.map(({ item, lists }) => (
          <li key={item.key} className="rounded-2xl bg-card p-4">
            <div className="flex items-center gap-3">
              <SenderLogo name={item.name} domain={logoDomain(item.key, item.spam)} category={item.category} />
              <p className="min-w-0 font-bold break-words">{item.name}</p>
            </div>
            {item.keepReason && (
              <p className="mt-2 text-sm font-semibold text-destructive">Are you sure? {item.keepReason}.</p>
            )}
            {item.spam && (
              <div className="mt-2">
                <SpamWarning reason={item.spam} />
              </div>
            )}
            <ul className="mt-1">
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
                    className="size-11 shrink-0"
                    aria-label={`Don't leave ${item.name}, ${list.address}`}
                    onClick={() => update((p) => toggleList(p, item, list.id))}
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
