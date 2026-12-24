"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { NO_PICKS, type Picks } from "@/lib/picks";
import { saveFacts, type Choices } from "@/lib/store";
import { useScan } from "./scan-provider";

/** Each screen has its own address, so the browser's Back and Forward work. */
export const PATHS = {
  list: "/",
  scan: "/scan",
  "one-at-a-time": "/one-at-a-time",
  review: "/review",
  done: "/sent",
  left: "/unsubscribed",
} as const;
export type PickView = keyof typeof PATHS;

const viewAt = (path: string): PickView =>
  (Object.keys(PATHS) as PickView[]).find((view) => PATHS[view] === path) ?? "list";

interface PickState {
  run: number;
  /** What this was restored from. */
  saved: Choices | null;
  /** The user changed something since. */
  changed?: boolean;
  picks: Picks;
}

interface PickContext {
  picks: Picks;
  view: PickView;
  update: (change: (picks: Picks) => Picks) => void;
  /** `replace` leaves the current screen out of the browser's history. */
  setView: (view: PickView, options?: { replace?: boolean }) => void;
}

const Context = createContext<PickContext | null>(null);

export function usePicks(): PickContext {
  const value = useContext(Context);
  if (!value) throw new Error("usePicks needs a PickProvider");
  return value;
}

function restore(run: number, saved: Choices | null): PickState {
  if (!saved) return { run, saved, picks: NO_PICKS };
  return {
    run,
    saved,
    picks: { selected: new Set(saved.selected), kept: new Set(saved.kept) },
  };
}

/** Choices last through new scans and reloads. Starting over or disconnecting clears them. */
export function PickProvider({ children }: { children: ReactNode }) {
  const { run, saved, status } = useScan().scan;
  const [stored, setStored] = useState<PickState>(() => restore(run, saved));
  if (stored.run !== run || stored.saved !== saved) setStored(restore(run, saved));

  const { changed } = stored;
  useEffect(() => {
    if (!changed || status === "loading") return;
    const { picks } = stored;
    void saveFacts({ choices: { selected: [...picks.selected], kept: [...picks.kept] } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a choice changes, not on every scan update
  }, [stored]);

  const update = useCallback(
    (change: (picks: Picks) => Picks) => setStored((s) => ({ ...s, changed: true, picks: change(s.picks) })),
    [],
  );
  const router = useRouter();
  const view = viewAt(usePathname());
  const setView = useCallback<PickContext["setView"]>(
    (view, { replace = false } = {}) => (replace ? router.replace(PATHS[view]) : router.push(PATHS[view])),
    [router],
  );

  const { picks } = stored;
  const value = useMemo(() => ({ picks, view, update, setView }), [picks, view, update, setView]);
  return <Context value={value}>{children}</Context>;
}
