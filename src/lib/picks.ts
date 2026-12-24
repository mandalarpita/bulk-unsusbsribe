import { canLeave, leavable, type Subscription } from "./subscriptions";

/** What the user has chosen so far. */
export interface Picks {
  /** Ids of mailing lists to leave. */
  selected: ReadonlySet<string>;
  /** Keys of senders to keep. */
  kept: ReadonlySet<string>;
}

export const NO_PICKS: Picks = { selected: new Set(), kept: new Set() };

function change(set: ReadonlySet<string>, ids: string[], on: boolean): Set<string> {
  const next = new Set(set);
  for (const id of ids) {
    if (on) next.add(id);
    else next.delete(id);
  }
  return next;
}

export function setSelected(picks: Picks, items: Subscription[], on: boolean): Picks {
  return {
    // Clearing a sender clears every list, including ones picked by hand.
    selected: change(picks.selected, on ? items.flatMap(leavable) : items.flatMap((item) => item.lists.map((list) => list.id)), on),
    kept: on ? change(picks.kept, items.map((item) => item.key), false) : picks.kept,
  };
}

export function toggleList(picks: Picks, item: Subscription, listId: string): Picks {
  const on = !picks.selected.has(listId);
  return {
    selected: change(picks.selected, [listId], on),
    kept: on ? change(picks.kept, [item.key], false) : picks.kept,
  };
}

/** Keeping a sender also takes it out of the selection. */
export function setKept(picks: Picks, item: Subscription, on: boolean): Picks {
  return {
    selected: on ? change(picks.selected, item.lists.map((list) => list.id), false) : picks.selected,
    kept: change(picks.kept, [item.key], on),
  };
}

export function selectionOf(picks: Picks, item: Subscription): "all" | "some" | "none" {
  const chosen = item.lists.filter((list) => canLeave(list) && picks.selected.has(list.id));
  if (chosen.length === 0) return "none";
  return leavable(item).every((id) => picks.selected.has(id)) ? "all" : "some";
}
