/**
 * Running totals: the only thing this app saves. Numbers only. Never add
 * sender names, addresses or links here.
 */
export interface Totals {
  requests: number;
  sent: number;
  needsYou: number;
  failed: number;
  sendersLeft: number;
  fewerPerMonth: number;
}

export const NO_TOTALS: Totals = {
  requests: 0,
  sent: 0,
  needsYou: 0,
  failed: 0,
  sendersLeft: 0,
  fewerPerMonth: 0,
};

const KEY = "bulk-unsubscribe-totals";
const FIELDS = Object.keys(NO_TOTALS) as (keyof Totals)[];
const listeners = new Set<() => void>();
let lastText: string | null = null;
let lastTotals = NO_TOTALS;

function parse(text: string | null): Totals {
  try {
    const saved = JSON.parse(text ?? "{}") ?? {};
    const totals = { ...NO_TOTALS };
    for (const field of FIELDS) {
      const value = saved[field];
      if (typeof value === "number" && Number.isFinite(value) && value > 0) totals[field] = value;
    }
    return totals;
  } catch {
    return NO_TOTALS;
  }
}

/** Returns the same object until something changes, as React expects. */
export function readTotals(): Totals {
  let text: string | null = null;
  try {
    text = window.localStorage.getItem(KEY);
  } catch {
    // Storage is switched off: carry on without totals.
  }
  if (text !== lastText) {
    lastText = text;
    lastTotals = parse(text);
  }
  return lastTotals;
}

function save(text: string | null): void {
  try {
    if (text === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, text);
  } catch {
    // Same as above.
  }
  for (const listener of listeners) listener();
}

export function addToTotals(more: Partial<Totals>): void {
  const totals = { ...readTotals() };
  for (const field of FIELDS) totals[field] += more[field] ?? 0;
  save(JSON.stringify(totals));
}

export const clearTotals = () => save(null);

export function watchTotals(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener); // other tabs
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}
