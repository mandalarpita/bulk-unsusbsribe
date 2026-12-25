import type { UnsubscribeMethod } from "./unsubscribe";
import { GRACE, stillEmailing, type MailingList, type Subscription } from "./subscriptions";

/** Every email that arrived between these two times has been checked. */
export interface Covered {
  from: number;
  at: number;
}

export type Stage =
  /**
   * `due` means enough time has passed, but newer emails haven't been checked.
   * `quiet` is how long nothing has come, as far as was checked, and `progress`
   * is how much of the needed silence that is, from 0 to 1.
   */
  | { name: "waiting"; by: number; due: boolean; quiet: number; progress: number }
  | { name: "stopped"; since: number }
  /** `method` is their newest unsubscribe link, since older ones may have expired. */
  | { name: "still"; lastEmail: number; method: UnsubscribeMethod };

/** An accepted request. */
export interface Asked {
  list: Pick<MailingList, "id" | "address" | "perMonth">;
  sender: { key: string };
  at: number;
  /** Set once the sender was seen to have stopped, so starting over doesn't lose it. */
  stopped?: boolean;
  /** Their last sign of life when that was decided. An email after it reopens the question. */
  quietSince?: number;
}

export interface NewAddress {
  item: Subscription;
  list: MailingList;
}

export interface Tracked {
  stages: Map<string, Stage>;
  /** The same company writing from an address that was never asked, by request. */
  newAddresses: Map<string, NewAddress>;
}

const DAY = 86_400_000;
const MIN_QUIET = DAY;
const MAX_QUIET = 60 * DAY;
/** How many of their latest emails show how irregular they are. */
const RECENT = 20;

/**
 * How long silence has to last before it means something: a day for someone who
 * writes several times a day, a month for someone who writes twice a month.
 * Twice their usual gap, or their longest recent one if that's longer.
 */
export function quietTime(perMonth: number, dates: number[] = []): number {
  const usual = perMonth > 0 ? (30.4 / perMonth) * DAY : Infinity;
  const recent = [...dates].sort((a, b) => a - b).slice(-RECENT);
  const longest = Math.max(0, ...recent.slice(1).map((date, i) => date - recent[i]));
  return Math.min(Math.max(usual * 2, longest, MIN_QUIET), MAX_QUIET);
}

export function trackRequests(
  asked: Asked[],
  /** Every list with a request, whatever came of it. */
  requested: ReadonlySet<string>,
  subscriptions: Subscription[],
  covered: Covered | null,
  now = Date.now(),
): Tracked {
  const byKey = new Map(subscriptions.map((item) => [item.key, item]));
  const stages = new Map<string, Stage>();
  const newAddresses = new Map<string, NewAddress>();
  const flagged = new Set<string>();

  // Newest request first, so a company is flagged once, on its latest card.
  for (const request of [...asked].sort((a, b) => b.at - a.at)) {
    const { list, sender, at } = request;
    const item = byKey.get(sender.key);
    // Receipts and alerts aren't a sign that anyone ignored a request.
    const unasked = (item?.lists ?? []).filter(
      (other) =>
        !requested.has(other.id) && !other.keepReason && other.firstReceived !== null && other.firstReceived > at,
    );

    // Some senders change the list's name but keep the address: that's still them.
    const same = (item?.lists ?? []).filter((other) => other.id === list.id);
    const newest = [...same, ...unasked.filter((other) => other.address === list.address)].reduce<MailingList | null>(
      (a, b) => ((b.lastReceived ?? 0) > (a?.lastReceived ?? 0) ? b : a),
      null,
    );
    const last = newest?.lastReceived ?? null;
    // The silence starts at their last email, or when we asked. It can't start in a stretch nobody checked.
    const silent = Math.max(at, last ?? 0);
    const start = Math.max(silent, covered?.from ?? 0);
    const before = (item?.emails ?? []).flatMap(({ address, date }) =>
      address === list.address && date !== null && date <= at ? [date] : [],
    );
    const needed = quietTime(list.perMonth, before);
    const by = start + needed;
    const known = request.stopped && (last === null || last <= (request.quietSince ?? at + GRACE));
    if (newest && last !== null && stillEmailing(at, last)) {
      stages.set(list.id, { name: "still", lastEmail: last, method: newest.method });
    } else if (known || (covered && covered.at >= by)) {
      stages.set(list.id, { name: "stopped", since: known ? Math.max(silent, request.quietSince ?? 0) : silent });
    } else {
      const quiet = Math.max((covered?.at ?? 0) - start, 0);
      stages.set(list.id, { name: "waiting", by, due: now >= by, quiet, progress: quiet / needed });
    }

    const addresses = new Set(asked.filter((other) => other.sender.key === sender.key).map((other) => other.list.address));
    const fresh = unasked.find((other) => !addresses.has(other.address));
    if (item && fresh && !flagged.has(sender.key)) {
      flagged.add(sender.key);
      newAddresses.set(list.id, { item, list: fresh });
    }
  }
  return { stages, newAddresses };
}
