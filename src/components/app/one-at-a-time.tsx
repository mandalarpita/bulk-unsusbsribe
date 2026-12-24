"use client";

import { ArrowLeft, ArrowRight, Heart, MailMinus, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { selectionOf, setKept, setSelected, type Picks } from "@/lib/picks";
import { isSafeToBulkSelect, sortSubscriptions, type Subscription } from "@/lib/subscriptions";
import { Heading } from "./heading";
import { usePicks } from "./pick-provider";
import { logoDomain, SenderLogo } from "./sender-logo";
import { AccountMenu } from "./site-chrome";
import { plural, verdict } from "./subscription-details";

function Key({ children }: { children: string }) {
  return (
    <kbd aria-hidden className="rounded border border-current/40 px-1.5 font-mono text-xs max-sm:hidden">
      {children}
    </kbd>
  );
}

/** Suggestions first, then the rest, leaving out anything already decided. */
function queueOf(subscriptions: Subscription[], picks: Picks): Subscription[] {
  const open = sortSubscriptions(subscriptions, "most-emails").filter(
    (item) =>
      isSafeToBulkSelect(item) && !picks.kept.has(item.key) && selectionOf(picks, item) === "none",
  );
  return [...open.filter((item) => item.leaveReason), ...open.filter((item) => !item.leaveReason)];
}

export function OneAtATime({ subscriptions }: { subscriptions: Subscription[] }) {
  const { picks, update, setView } = usePicks();
  const [queue] = useState(() => queueOf(subscriptions, picks));
  /** The choices as they were before each step, for undo. */
  const [history, setHistory] = useState<Picks[]>([]);

  const item = queue[history.length] as Subscription | undefined;
  const selected = subscriptions.filter((s) => selectionOf(picks, s) !== "none").length;

  const decide = (choice: "leave" | "keep") => {
    if (!item) return;
    setHistory([...history, picks]);
    update((p) => (choice === "leave" ? setSelected(p, [item], true) : setKept(p, item, true)));
  };
  const undo = () => {
    const before = history.at(-1);
    if (!before) return;
    setHistory(history.slice(0, -1));
    update(() => before);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    const actions: Record<string, () => void> = {
      l: () => decide("leave"),
      k: () => decide("keep"),
      u: undo,
      escape: () => setView("list"),
    };
    const action = actions[event.key.toLowerCase()];
    if (!action) return;
    event.preventDefault();
    action();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const subjects = item
    ? [...item.emails].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, 3)
    : [];
  return (
    <>
      <Heading
        actions={
          <>
            <Button size="tall" variant="outline" onClick={() => setView("list")}>
              <ArrowLeft aria-hidden /> Back
            </Button>
            <AccountMenu />
          </>
        }
      >
        {item ? "Leave or keep?" : "That's all of them"}
      </Heading>
      <div className="m-auto w-full max-w-lg">
        <p className="mb-3 flex justify-between gap-3 text-muted-foreground tabular-nums">
          <span>{item && `${history.length + 1} of ${queue.length}`}</span>
          <span>{selected} selected</span>
        </p>
        <div aria-live="polite" aria-atomic>
          {item ? (
            <section key={item.key} className="rounded-3xl bg-card p-7 text-center">
              <SenderLogo
                name={item.name}
                domain={logoDomain(item.key, item.spam)}
                category={item.category}
                className="mx-auto size-18 rounded-3xl text-2xl"
              />
              <h2 className="mt-4 text-2xl font-bold break-words">{item.name}</h2>
              <p className="mt-1 text-muted-foreground">{verdict(item)}</p>
              <p className="mt-4 text-lg font-semibold">
                {item.leaveReason ?? `${plural(item.emails.length, "email")}, ${item.unreadPercent}% unread`}
              </p>
              <ul className="mt-4 divide-y border-t text-left">
                {subjects.map((email) => (
                  <li key={email.id} className="truncate py-2">
                    {email.subject || "No subject"}
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p className="rounded-3xl bg-card p-8 text-center text-muted-foreground">
              Senders worth keeping and possible spam were left out.
            </p>
          )}
        </div>
        {item ? (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Button variant="outline" aria-keyshortcuts="k" className="h-14 gap-2 text-base" onClick={() => decide("keep")}>
              <Heart aria-hidden /> Keep <Key>K</Key>
            </Button>
            <Button aria-keyshortcuts="l" className="h-14 gap-2 text-base" onClick={() => decide("leave")}>
              <MailMinus aria-hidden /> Leave <Key>L</Key>
            </Button>
          </div>
        ) : (
          <Button
            className="mt-4 h-14 w-full gap-2 text-base"
            disabled={selected === 0}
            focusableWhenDisabled
            onClick={() => setView("review")}
          >
            Review {selected} selected <ArrowRight aria-hidden />
          </Button>
        )}
        <Button
          variant="ghost"
          aria-keyshortcuts="u"
          className="mt-3 h-11 w-full gap-2"
          disabled={history.length === 0}
          focusableWhenDisabled
          onClick={undo}
        >
          <Undo2 aria-hidden /> Undo <Key>U</Key>
        </Button>
      </div>
    </>
  );
}
