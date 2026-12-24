"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { NO_PICKS, type Picks } from "@/lib/picks";
import { saveFacts, type Choices } from "@/lib/store";
import { useScan } from "./scan-provider";

export type PickView = "list" | "scan" | "one-at-a-time" | "review" | "done" | "left";

interface PickState {
  run: number;
  /** What this was restored from. */
  saved: Choices | null;
  /** The user changed something since. */
  changed?: boolean;
  picks: Picks;
  view: PickView;
}

interface PickContext {
  picks: Picks;
  view: PickView;
  update: (change: (picks: Picks) => Picks) => void;
  setView: (view: PickView) => void;
}

const Context = createContext<PickContext | null>(null);

export function usePicks(): PickContext {
  const value = useContext(Context);
  if (!value) throw new Error("usePicks needs a PickProvider");
  return value;
}

/** Pages that make sense to come back to. The others belong to one moment. */
const LASTING: string[] = ["list", "scan", "left"] satisfies PickView[];

function restore(run: number, saved: Choices | null): PickState {
  if (!saved) return { run, saved, picks: NO_PICKS, view: "list" };
  return {
    run,
    saved,
    picks: { selected: new Set(saved.selected), kept: new Set(saved.kept) },
    view: LASTING.includes(saved.view) ? (saved.view as PickView) : "list",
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
    const { picks, view } = stored;
    void saveFacts({ choices: { selected: [...picks.selected], kept: [...picks.kept], view } });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when a choice changes, not on every scan update
  }, [stored]);

  const update = useCallback(
    (change: (picks: Picks) => Picks) => setStored((s) => ({ ...s, changed: true, picks: change(s.picks) })),
    [],
  );
  const setView = useCallback((view: PickView) => setStored((s) => ({ ...s, changed: true, view })), []);

  const { picks, view } = stored;
  const value = useMemo(() => ({ picks, view, update, setView }), [picks, view, update, setView]);
  return <Context value={value}>{children}</Context>;
}
