"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef } from "react";

import { ConnectScreen } from "./connect-screen";
import { usePicks } from "./pick-provider";
import { useScan } from "./scan-provider";
import { useSession } from "./session-provider";
import { SetupScreen } from "./setup-screen";
import { StartScreen } from "./start-screen";
import { Workspace } from "./workspace";

export function Home() {
  const { state } = useSession();
  const { scan } = useScan();
  const { view } = usePicks();
  const loading = state.status === "loading" || (state.status === "connected" && scan.status === "loading");
  // Senders already left are kept after starting over, so that page always opens.
  const fresh = view !== "left" && scan.status === "idle" && scan.checkedEver === 0 && scan.records.length === 0;
  const screen = loading
    ? "loading"
    : state.status !== "connected"
      ? state.status
      : fresh
        ? "start"
        : "workspace";

  // When the screen changes, move focus to its heading so that keyboard and
  // screen reader users land on the new content.
  const previous = useRef(screen);
  useEffect(() => {
    if (previous.current !== screen && previous.current !== "loading") {
      document.querySelector<HTMLElement>("main h1")?.focus();
    }
    previous.current = screen;
  }, [screen]);

  if (loading) {
    return (
      <p role="status" className="m-auto flex items-center gap-2 text-muted-foreground">
        <LoaderCircle aria-hidden className="size-5 animate-spin" /> Opening your mailbox…
      </p>
    );
  }
  if (state.status === "setup") return <SetupScreen missing={state.missing} />;
  if (state.status === "ready") return <ConnectScreen state={state} />;
  return fresh ? <StartScreen /> : <Workspace />;
}
