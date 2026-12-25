import type { EmailRecord } from "./gmail/scan";
import { categoryOf, protectedReason, spamReason, type Category } from "./rules";
import { groupSenders, type Sender } from "./senders";
import { parseUnsubscribe, type UnsubscribeMethod } from "./unsubscribe";

export type Level = "low" | "medium" | "high";

/** One thing you can leave: a mailing list with its own unsubscribe link. */
export interface MailingList {
  id: string;
  address: string;
  /** The list's own name, when it says more than the address. */
  title: string | null;
  count: number;
  firstReceived: number | null;
  lastReceived: number | null;
  method: UnsubscribeMethod;
  perMonth: number;
  /** True once the sender accepted a request to leave this list. */
  left: boolean;
  /** Why it is never picked in bulk, or null. */
  keepReason: string | null;
}

export interface Subscription extends Sender {
  lists: MailingList[];
  category: Category;
  perMonth: number;
  unreadPercent: number;
  /** Higher means more signs of interest. */
  score: number;
  level: Level;
  spam: string | null;
  /** Why the whole sender is worth keeping, or null. */
  keepReason: string | null;
  /** Why it's under "Suggested to leave", or null. */
  leaveReason: string | null;
}

const DAY = 86_400_000;
const MONTH = 30.4 * DAY;
const MIN_WINDOW = 7 * DAY;

const latest = (emails: EmailRecord[]) =>
  emails.reduce((a, b) => ((b.date ?? 0) > (a.date ?? 0) ? b : a));

function listsOf(sender: Sender, perMonth: number, left: ReadonlySet<string>): MailingList[] {
  const idsByAddress = new Map<string, Set<string>>();
  const countByAddress = new Map<string, number>();
  for (const { address, listId } of sender.emails) {
    if (!idsByAddress.has(address)) idsByAddress.set(address, new Set());
    idsByAddress.get(address)!.add(listId ?? "");
    countByAddress.set(address, (countByAddress.get(address) ?? 0) + 1);
  }

  const groups = new Map<string, EmailRecord[]>();
  for (const email of sender.emails) {
    // Some senders use a new List-Id for every email, so it names no real list.
    const ids = idsByAddress.get(email.address)!.size;
    const usable = ids <= 2 || ids <= countByAddress.get(email.address)! / 3;
    const id = `${email.address} ${usable ? (email.listId ?? "") : ""}`;
    groups.set(id, [...(groups.get(id) ?? []), email]);
  }

  return [...groups]
    .map(([id, emails]) => {
      const newest = latest(emails); // older links may have expired
      const title = newest.listId?.replace(/<[^>]*>/g, "").replace(/"/g, "").trim();
      return {
        id,
        address: newest.address,
        title: title && title.length < 60 ? title : null,
        count: emails.length,
        firstReceived: emails.reduce<number | null>(
          (first, { date }) => (date !== null && (first === null || date < first) ? date : first),
          null,
        ),
        lastReceived: newest.date,
        method: parseUnsubscribe(newest.listUnsubscribe, newest.listUnsubscribePost),
        perMonth: (perMonth * emails.length) / sender.emails.length,
        left: left.has(id),
        keepReason: emails.reduce<string | null>((found, facts) => found ?? protectedReason(facts), null),
      };
    })
    .sort((a, b) => b.count - a.count);
}

const tabOf = (email: EmailRecord) => email.category ?? "INBOX";

/** How far back the scan reached in each tab, since busy tabs cover less time. */
function windowsOf(records: EmailRecord[], now: number): Map<string, number> {
  const dates = new Map<string, number[]>();
  for (const email of records) {
    if (email.date === null) continue;
    dates.set(tabOf(email), [...(dates.get(tabOf(email)) ?? []), email.date]);
  }
  return new Map(
    [...dates].map(([tab, all]) => {
      all.sort((a, b) => a - b);
      // Skips the oldest 2%, so one email with a wrong date can't stretch it.
      const oldest = all[Math.floor(all.length * 0.02)];
      return [tab, Math.max(now - oldest, MIN_WINDOW)];
    }),
  );
}

export function describeWindow(ms: number): string {
  const days = Math.round(ms / DAY);
  if (days < 14) return `${days} days`;
  if (days < 60) return `${Math.round(days / 7)} weeks`;
  return `${Math.round(ms / MONTH)} months`;
}

function interactionScore(sender: Sender, perMonth: number, replied: boolean): number {
  const { emails, unread } = sender;
  const share = (n: number) => n / emails.length;
  return (
    share(emails.length - unread) * 60 +
    share(emails.filter((email) => email.important).length) * 15 +
    (emails.some((email) => email.starred) ? 25 : 0) +
    (replied ? 40 : 0) -
    Math.min(perMonth, 30) / 3 // lots of email that goes unread counts against it
  );
}

export function levelOf(score: number): Level {
  if (score < 20) return "low";
  return score < 50 ? "medium" : "high";
}

export const canLeave = (list: MailingList) => list.method.kind !== "none" && !list.left;

/** From this many emails a month, a sender counts as busy. */
export const BUSY_PER_MONTH = 8;

const SUGGEST_MIN_EMAILS = 3;
const SUGGEST_MIN_UNREAD = 70;

export function findSubscriptions(
  records: EmailRecord[],
  wroteTo: ReadonlySet<string>,
  left: ReadonlySet<string> = new Set(),
  now = Date.now(),
): Subscription[] {
  const windows = windowsOf(records, now);

  return groupSenders(records).map((sender) => {
    const { emails } = sender;
    const counts = new Map<string, number>();
    for (const email of emails) counts.set(tabOf(email), (counts.get(tabOf(email)) ?? 0) + 1);
    let perMonth = 0;
    let window = MIN_WINDOW;
    for (const [tab, count] of counts) {
      const covered = windows.get(tab) ?? MIN_WINDOW;
      perMonth += count / (covered / MONTH);
      window = Math.max(window, covered);
    }

    const people = [...new Map(emails.map((email) => [`${email.address} ${email.name}`, email])).values()];
    const firstReason = (rule: (facts: EmailRecord) => string | null) =>
      people.reduce<string | null>((found, facts) => found ?? rule(facts), null);

    const replied = emails.some((email) => wroteTo.has(email.address));
    const score = interactionScore(sender, perMonth, replied);
    const level = levelOf(score);
    const unreadPercent = Math.round((sender.unread / emails.length) * 100);
    const lists = listsOf(sender, perMonth, left);
    const spam = firstReason(spamReason);
    // One address that sends alerts protects its own list, not the sender's newsletters.
    const allProtected = lists.every((list) => list.keepReason);
    const keepReason = spam ? null : replied ? "You've written to them" : allProtected ? lists[0].keepReason : null;
    const suggested =
      !spam &&
      !keepReason &&
      level === "low" &&
      emails.length >= SUGGEST_MIN_EMAILS &&
      unreadPercent >= SUGGEST_MIN_UNREAD &&
      !emails.some((email) => email.starred) &&
      lists.some((list) => canLeave(list) && !list.keepReason);

    return {
      ...sender,
      lists,
      category: categoryOf(latest(emails), latest(emails).category),
      perMonth,
      unreadPercent,
      score,
      level,
      spam,
      keepReason,
      leaveReason: suggested
        ? `${emails.length} emails in ${describeWindow(window)}, ${unreadPercent}% unread`
        : null,
    };
  });
}

export type SortKey = "least" | "most-emails" | "unread" | "recent" | "name";

export const SORT_LABELS: Record<SortKey, string> = {
  "most-emails": "Most emails",
  unread: "Most unread",
  least: "Least interaction",
  recent: "Most recent",
  name: "Name",
};

const COMPARE: Record<SortKey, (a: Subscription, b: Subscription) => number> = {
  least: (a, b) => a.score - b.score,
  "most-emails": (a, b) => b.emails.length - a.emails.length,
  unread: (a, b) => b.unreadPercent - a.unreadPercent,
  recent: (a, b) => (b.lastReceived ?? 0) - (a.lastReceived ?? 0),
  name: () => 0,
};

export function sortSubscriptions(items: Subscription[], by: SortKey): Subscription[] {
  return [...items].sort((a, b) => COMPARE[by](a, b) || a.name.localeCompare(b.name));
}

/**
 * The lists that picking a whole sender picks. Protected ones, such as security
 * alerts, are left out unless the sender has nothing else.
 */
export function leavable(item: Subscription): string[] {
  const open = item.lists.filter(canLeave);
  const usual = open.filter((list) => !list.keepReason);
  return (usual.length > 0 ? usual : open).map((list) => list.id);
}

/** Protected, or read often. */
export const isWorthKeeping = (item: Subscription) =>
  !item.spam && (item.keepReason !== null || item.level === "high");

/** Whether "Select all" may pick it. */
export const isSafeToBulkSelect = (item: Subscription) =>
  !item.spam && !isWorthKeeping(item) && leavable(item).length > 0;

export const isFullyLeft = (item: Subscription) =>
  leavable(item).length === 0 && item.lists.some((list) => list.left);

const WEEK = 7 * DAY;

/** How often they write, in the unit that reads best. */
export function describePace(perMonth: number): string {
  if (perMonth >= 30.4) return `${Math.round(perMonth / 30.4)} a day`;
  if (perMonth >= 30.4 / 7) return `${Math.round((perMonth * 7) / 30.4)} a week`;
  return perMonth >= 1 ? `${Math.round(perMonth)} a month` : "less than 1 a month";
}

/** Emails in each of the last 12 weeks, oldest first. */
export function weeklyCounts(emails: EmailRecord[], now = Date.now()): number[] {
  const weeks = Array<number>(12).fill(0);
  for (const { date } of emails) {
    if (date === null) continue;
    const ago = Math.floor((now - date) / WEEK);
    if (ago >= 0 && ago < 12) weeks[11 - ago]++;
  }
  return weeks;
}

/** Senders may take a few days to act, so earlier emails don't count. */
export const GRACE = 5 * DAY;

export const stillEmailing = (askedAt: number, lastReceived: number | null) =>
  lastReceived !== null && lastReceived > askedAt + GRACE;
