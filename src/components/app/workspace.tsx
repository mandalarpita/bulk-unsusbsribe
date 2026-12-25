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

  // The list grows while a scan runs. The other screens hold still, so what's
  // being decided there doesn't change halfway.
  const [shown, setShown] = useState({ view, records: scan.records, wroteTo: scan.wroteTo });
  const live = view === "list";
  if (shown.view !== view || (shown.records.length === 0 && scan.records.length > 0)) {
    setShown({ view, records: scan.records, wroteTo: scan.wroteTo });
  }
  const { records, wroteTo } = live ? scan : shown;
  const subscriptions = useSubscriptions(records, wroteTo);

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
      scanning={scan.status === "scanning"}
      setup={setup}
      onSetup={(change) => setSetup((now) => ({ ...now, ...change }))}
    />
  );
}
