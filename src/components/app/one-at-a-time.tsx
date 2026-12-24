"use client";

import { ArrowLeft, ArrowRight, Heart, MailMinus, Undo2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { Button } from "@/components/ui/button";
import { selectionOf, setKept, setSelected, type Picks } from "@/lib/picks";
import { play } from "@/lib/sound";
import { isSafeToBulkSelect, sortSubscriptions, type Subscription } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";
import { Heading } from "./heading";
import { usePicks } from "./pick-provider";
import { MiniStamp, Postmark } from "./stamp";
import { formatDate, number, plural, verdict } from "./subscription-details";

function Key({ children }: { children: string }) {
  return (
    <kbd aria-hidden className="rounded-sm border border-current px-1.5 font-mono text-xs max-sm:hidden">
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

/** How far a card has to be dragged to count. */
const THROW = 110;

/** The front of an envelope: who sent it, and what they keep writing. */
function Envelope({ item, hidden }: { item: Subscription; hidden?: boolean }) {
  const subjects = [...item.emails].sort((a, b) => (b.date ?? 0) - (a.date ?? 0)).slice(0, 4);
  return (
    <section
      aria-hidden={hidden}
      className="flex h-full flex-col overflow-hidden rounded-md bg-card text-card-foreground shadow-[0_10px_30px_rgb(6_14_48/0.4)]"
    >
      <span aria-hidden className="airmail h-3.5 shrink-0" />
      <div className="flex min-h-0 flex-1 flex-col p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl leading-tight font-extrabold break-words sm:text-3xl">{item.name}</h2>
            <p className="mt-1 text-muted-foreground">{verdict(item)}</p>
          </div>
          <span className="size-24 shrink-0 sm:size-32">
            <MiniStamp
              name={item.name}
              senderKey={item.key}
              spam={item.spam}
              category={item.category}
              count={item.emails.length}
            />
          </span>
        </div>
        <p className="mt-3 text-lg font-bold">
          {item.leaveReason ?? `${plural(item.emails.length, "email")}, ${item.unreadPercent}% unread`}
        </p>
        <ul className="mt-auto pt-3">
          {subjects.map((email) => (
            <li key={email.id} className="flex gap-3 border-t py-2">
              <span className="min-w-0 flex-1 truncate">{email.subject || "No subject"}</span>
              <span className="shrink-0 text-sm text-muted-foreground">{formatDate(email.date)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

type Choice = "leave" | "keep";

export function OneAtATime({ subscriptions }: { subscriptions: Subscription[] }) {
  const { picks, update, setView } = usePicks();
  const [queue] = useState(() => queueOf(subscriptions, picks));
  /** The choices as they were before each step, for undo. */
  const [history, setHistory] = useState<Picks[]>([]);
  /** The card on its way out. */
  const [gone, setGone] = useState<{ item: Subscription; choice: Choice; from: number; id: number } | null>(null);
  const [pull, setPull] = useState(0);
  const grabbed = useRef<number | null>(null);

  const item = queue[history.length] as Subscription | undefined;
  const next = queue[history.length + 1] as Subscription | undefined;
  const chosen = subscriptions.filter((s) => selectionOf(picks, s) !== "none");
  const fewer = Math.round(chosen.reduce((sum, s) => sum + s.perMonth, 0));

  const decide = (choice: Choice) => {
    if (!item) return;
    play(choice === "leave" ? "stamp" : "keep");
    setGone({ item, choice, from: pull, id: (gone?.id ?? 0) + 1 });
    setPull(0);
    setHistory([...history, picks]);
    update((p) => (choice === "leave" ? setSelected(p, [item], true) : setKept(p, item, true)));
  };
  const undo = () => {
    const before = history.at(-1);
    if (!before) return;
    play("lift");
    setGone(null);
    setHistory(history.slice(0, -1));
    update(() => before);
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    const actions: Record<string, () => void> = {
      l: () => decide("leave"),
      arrowleft: () => decide("leave"),
      k: () => decide("keep"),
      arrowright: () => decide("keep"),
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

  const release = () => {
    if (grabbed.current === null) return;
    grabbed.current = null;
    if (pull <= -THROW) decide("leave");
    else if (pull >= THROW) decide("keep");
    else setPull(0);
  };
  const drag = {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      grabbed.current = event.clientX;
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (grabbed.current !== null) setPull(event.clientX - grabbed.current);
    },
    onPointerUp: release,
    onPointerCancel: release,
  };
  const sure = Math.min(Math.abs(pull) / THROW, 1);

  return (
    <>
      <Heading
        actions={
          <Button variant="line" onClick={() => setView("list")}>
            <ArrowLeft aria-hidden /> Back
          </Button>
        }
      >
        {item ? "Leave or keep?" : "That's all of them"}
      </Heading>
      <div className="m-auto w-full max-w-xl">
        <div className="mb-3 flex items-end justify-between gap-3 font-semibold tabular-nums">
          <span>{item && `${history.length + 1} of ${queue.length}`}</span>
          <span>
            {chosen.length} selected
            {fewer > 0 && <span className="max-sm:hidden">, about {number(fewer)} fewer a month</span>}
          </span>
        </div>
        <span aria-hidden className="mb-5 block h-1.5 bg-well">
          <span
            className="block h-full origin-left bg-sun transition-transform duration-300"
            style={{ transform: `scaleX(${queue.length ? history.length / queue.length : 1})` }}
          />
        </span>

        <div className="relative h-[25rem]">
          {next && (
            <div aria-hidden className="absolute inset-0 translate-y-4 scale-[0.95] brightness-90">
              <Envelope item={next} hidden />
            </div>
          )}
          <div aria-live="polite" aria-atomic className="relative h-full">
            {item ? (
              <div
                key={item.key}
                {...drag}
                className={cn(
                  "relative h-full cursor-grab touch-pan-y select-none active:cursor-grabbing",
                  pull === 0 && "next-card transition-transform duration-200",
                )}
                style={{ transform: `translateX(${pull}px) rotate(${pull / 28}deg)` }}
              >
                <Envelope item={item} />
                {pull !== 0 && (
                  <Postmark
                    word={pull < 0 ? "LEAVING" : "KEEP"}
                    tone={pull < 0 ? "leave" : "keep"}
                    className="absolute top-1/3 left-1/2 w-72 -translate-x-1/2"
                    style={{ opacity: sure, scale: String(1.5 - sure / 2) }}
                  />
                )}
              </div>
            ) : (
              <p className="grid h-full place-items-center rounded-md bg-card p-8 text-center text-lg text-card-foreground">
                Senders worth keeping and possible spam were left out.
              </p>
            )}
          </div>
          {gone && (
            <div
              key={gone.id}
              aria-hidden
              className="fly pointer-events-none absolute inset-0 z-10"
              onAnimationEnd={() => setGone(null)}
              style={
                {
                  "--from": `${gone.from}px`,
                  "--turn": `${gone.from / 28}deg`,
                  "--to": gone.choice === "leave" ? "-80vw" : "80vw",
                  "--spin": gone.choice === "leave" ? "-24deg" : "24deg",
                } as CSSProperties
              }
            >
              <Envelope item={gone.item} hidden />
              <Postmark
                word={gone.choice === "leave" ? "LEAVING" : "KEEP"}
                tone={gone.choice}
                className="absolute top-1/3 left-1/2 w-72 -translate-x-1/2"
              />
            </div>
          )}
        </div>

        {item ? (
          <div className="mt-9 grid grid-cols-[1fr_auto_1fr] gap-3">
            <Button size="big" variant="leave" aria-keyshortcuts="l ArrowLeft" className="px-3" onClick={() => decide("leave")}>
              <MailMinus aria-hidden /> Leave <Key>L</Key>
            </Button>
            <UndoButton disabled={history.length === 0} onClick={undo} />
            <Button
              size="big"
              aria-keyshortcuts="k ArrowRight"
              className="bg-keep px-3 text-white hover:bg-[#096444]"
              onClick={() => decide("keep")}
            >
              <Heart aria-hidden /> Keep <Key>K</Key>
            </Button>
          </div>
        ) : (
          <div className="mt-9 grid grid-cols-[auto_1fr] gap-3">
            <UndoButton disabled={history.length === 0} onClick={undo} />
            <Button size="big" disabled={chosen.length === 0} focusableWhenDisabled onClick={() => setView("review")}>
              Review {chosen.length} selected <ArrowRight aria-hidden />
            </Button>
          </div>
        )}
      </div>
    </>
  );
}

function UndoButton({ disabled, onClick }: { disabled: boolean; onClick: () => void }) {
  return (
    <Button
      size="big"
      variant="line"
      aria-keyshortcuts="u"
      className="px-4"
      disabled={disabled}
      focusableWhenDisabled
      onClick={onClick}
    >
      <Undo2 aria-hidden /> <span className="max-sm:sr-only">Undo</span> <Key>U</Key>
    </Button>
  );
}
