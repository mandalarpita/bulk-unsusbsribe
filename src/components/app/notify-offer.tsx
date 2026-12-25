"use client";

import { Bell, BellRing } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { readNotify, toggleNotify, watchNotify } from "@/lib/notify";
import { useScan } from "./scan-provider";

const OFFER_AFTER = 30_000;
const THANKS_FOR = 5000;

/** Asks once a check has run for a while, on any screen. It floats, so nothing moves. */
export function NotifyOffer() {
  const { scan } = useScan();
  // Mounted again for each run, so each long run may ask once.
  return scan.status === "scanning" ? <Offer paused={scan.paused} /> : null;
}

function Offer({ paused }: { paused: boolean }) {
  const state = useSyncExternalStore(watchNotify, readNotify, () => "unsupported" as const);
  const [step, setStep] = useState<"early" | "ask" | "answered" | "closed">("early");

  useEffect(() => {
    if (step !== "early" && step !== "answered") return;
    const timer = setTimeout(
      () => setStep(step === "early" ? "ask" : "closed"),
      step === "early" ? OFFER_AFTER : THANKS_FOR,
    );
    return () => clearTimeout(timer);
  }, [step]);

  const ask = step === "ask" && state === "off" && !paused;
  // Closing the browser's question without an answer leaves it off.
  const answer =
    step !== "answered"
      ? null
      : state === "on"
        ? "You’ll get a notification when it’s done"
        : state === "blocked"
          ? "Notifications are blocked in your browser’s settings"
          : null;
  const shown = ask || answer !== null;
  const leave = (next: "answered" | "closed") => {
    setStep(next);
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  };

  return (
    <aside
      aria-label="Notification"
      className={
        shown
          ? "offer fixed bottom-24 left-4 z-20 w-80 max-w-[calc(100vw-2rem)] rounded-lg bg-card p-4 text-card-foreground shadow-float sm:left-7 2xl:bottom-5"
          : "sr-only"
      }
    >
      {/* Always here, so a screen reader hears the words arrive. */}
      <p role="status" className="flex items-center gap-2.5 text-sm font-semibold">
        {shown && <BellRing aria-hidden className="size-4 shrink-0" />}
        {ask ? "Still checking. Notify you when it’s done?" : answer}
      </p>
      {ask && (
        <div className="mt-3 flex gap-2">
          <Button onClick={() => void toggleNotify().then(() => leave("answered"))}>
            <Bell aria-hidden /> Notify me
          </Button>
          <Button variant="ghost" onClick={() => leave("closed")}>
            Not now
          </Button>
        </div>
      )}
    </aside>
  );
}
