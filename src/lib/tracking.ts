import type { UnsubscribeMethod } from "./unsubscribe";
import { stillEmailing, GRACE, type MailingList, type Subscription } from "./subscriptions";

/** Every email that arrived between these two times has been checked. */
export interface Covered {
  from: number;
  at: number;
}

export type Stage =
  /** `due` means enough time has passed, but newer emails haven't been checked. */
  | { name: "waiting"; by: number; due: boolean }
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
const MIN_QUIET = 7 * DAY;
const MAX_QUIET = 60 * DAY;

/** Three times their usual gap: long enough that silence isn't just a quiet spell. */
function quietTime(perMonth: number): number {
  const gap = perMonth > 0 ? (30.4 / perMonth) * DAY : Infinity;
  return Math.min(Math.max(gap * 3, MIN_QUIET), MAX_QUIET);
}

/** When silence starts to mean they stopped. */
export const knowBy = (asked: Asked, covered: Covered | null) =>
  Math.max(asked.at, covered?.from ?? 0) + GRACE + quietTime(asked.list.perMonth);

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
    const by = knowBy(request, covered);
    if (newest && last !== null && stillEmailing(at, last)) {
      stages.set(list.id, { name: "still", lastEmail: last, method: newest.method });
    } else if (request.stopped || (covered && covered.at >= by)) {
      stages.set(list.id, { name: "stopped", since: Math.max(at, last ?? 0) });
    } else {
      stages.set(list.id, { name: "waiting", by, due: now >= by });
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
