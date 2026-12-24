"use client";

import { useEffect, useRef, useState } from "react";

import { DoneScreen } from "./done-screen";
import { useLeave } from "./leave-provider";
import { LeftScreen } from "./left-screen";
import { OneAtATime } from "./one-at-a-time";
import { usePicks } from "./pick-provider";
import { ReviewScreen } from "./review-screen";
import { ScanView } from "./scan-progress";
import { useScan } from "./scan-provider";
import { Dashboard, LIST_SETUP } from "./dashboard";
import { useSubscriptions } from "./use-subscriptions";

/** Everything after the first scan has started. */
export function Workspace() {
  const { scan } = useScan();
  const { view } = usePicks();
  const { batch } = useLeave();
  const [setup, setSetup] = useState(LIST_SETUP);

  // The list holds still while a scan runs, so a card never moves under the
  // pointer. It catches up when it's opened, or when asked.
  const [shown, setShown] = useState({ view, records: scan.records, wroteTo: scan.wroteTo });
  const catchUp = () => setShown({ view, records: scan.records, wroteTo: scan.wroteTo });
  if (shown.view !== view) {
    // A new address flagged on the Unsubscribed page may not be in the held list yet.
    if (view === "list" || (shown.view === "left" && view === "review")) catchUp();
    else setShown({ ...shown, view });
  } else if (shown.records.length === 0 && scan.records.length > 0) catchUp();
  const subscriptions = useSubscriptions(shown.records, shown.wroteTo);

  const scanFirst = view === "list" && scan.records.length === 0 && scan.status === "scanning";
  const screen = scanFirst ? "scan" : view;
  const previous = useRef(screen);
  // On Back and Forward the browser returns to where the page was scrolled.
  const travelled = useRef(false);
  useEffect(() => {
    const listener = () => {
      travelled.current = true;
    };
    window.addEventListener("popstate", listener);
    return () => window.removeEventListener("popstate", listener);
  }, []);
  useEffect(() => {
    if (previous.current === screen) return;
    previous.current = screen;
    if (!travelled.current) window.scrollTo(0, 0);
    travelled.current = false;
    document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true });
  }, [screen]);

  if (screen === "scan") return <ScanView />;
  if (screen === "one-at-a-time") return <OneAtATime subscriptions={subscriptions} />;
  if (screen === "review") return <ReviewScreen subscriptions={subscriptions} />;
  // After a reload there may be nothing just sent to show.
  if (screen === "done" && batch > 0) return <DoneScreen />;
  if (screen === "left" || screen === "done") return <LeftScreen />;
  return (
    <Dashboard
      subscriptions={subscriptions}
      fresh={scan.records.length - shown.records.length}
      onShowFresh={catchUp}
      setup={setup}
      onSetup={(change) => setSetup((now) => ({ ...now, ...change }))}
    />
  );
}
