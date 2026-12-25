import { expect, it } from "vitest";

import type { EmailRecord } from "./gmail/scan";
import { NO_PICKS, selectionOf, setKept, setSelected, toggleList } from "./picks";
import { describePace, describeWindow, findSubscriptions, isSafeToBulkSelect, leavable, sortSubscriptions, stillEmailing, weeklyCounts } from "./subscriptions";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 1);
let next = 0;

function emails(count: number, more: Partial<EmailRecord> = {}): EmailRecord[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(next++),
    name: "Fern",
    address: "hi@fern.com",
    subject: "Hello",
    date: NOW - (i * 90 * DAY) / Math.max(count - 1, 1),
    unread: true,
    starred: false,
    important: false,
    category: "CATEGORY_PROMOTIONS",
    listId: null,
    listUnsubscribe: "<https://fern.com/u>",
    listUnsubscribePost: "List-Unsubscribe=One-Click",
    ...more,
  }));
}

const find = (records: EmailRecord[], wroteTo: string[] = []) =>
  findSubscriptions(records, new Set(wroteTo), new Set(), NOW);

it("suggests senders left unread, with a plain reason", () => {
  const [fern] = find([...emails(23), ...emails(1, { unread: false })]);
  expect(fern.leaveReason).toBe("24 emails in 3 months, 96% unread");
  expect(fern.level).toBe("low");
  expect(Math.round(fern.perMonth)).toBe(8);
});

it.each([
  ["too few emails", emails(2), []],
  ["mostly read", emails(10, { unread: false }), []],
  ["starred", [...emails(9), ...emails(1, { starred: true })], []],
  ["written to", emails(10), ["hi@fern.com"]],
  ["a bank", emails(10, { name: "Fern Bank" }), []],
  ["likely spam", emails(10, { name: "PayPal" }), []],
  ["no way to leave", emails(10, { listUnsubscribe: "<nothing>" }), []],
])("doesn't suggest: %s", (_why, records, wroteTo) => {
  expect(find(records, wroteTo)[0].leaveReason).toBeNull();
});

it("protects an address that sends alerts without hiding the sender's newsletters", () => {
  const [linkedIn] = find([
    ...emails(20, { name: "LinkedIn", address: "messages-noreply@linkedin.com" }),
    ...emails(2, { name: "LinkedIn", address: "security-noreply@linkedin.com" }),
  ]);
  expect(linkedIn.keepReason).toBeNull();
  expect(linkedIn.leaveReason).not.toBeNull();
  expect(isSafeToBulkSelect(linkedIn)).toBe(true);
  // Picking the sender leaves the alerts alone, but they can still be picked by hand.
  expect(leavable(linkedIn).join()).not.toContain("security");
  const picks = setSelected(NO_PICKS, [linkedIn], true);
  expect(picks.selected.size).toBe(1);
  expect(selectionOf(picks, linkedIn)).toBe("all");
  const byHand = toggleList(NO_PICKS, linkedIn, linkedIn.lists[1].id);
  expect(selectionOf(byHand, linkedIn)).toBe("some");
  expect(setSelected(byHand, [linkedIn], false).selected.size).toBe(0);
});

it("keeps a sender that only sends receipts", () => {
  const [fern] = find(emails(10, { address: "receipts@fern.com" }));
  expect(fern.keepReason).toMatch(/receipts/);
  expect(isSafeToBulkSelect(fern)).toBe(false);
});

it("counts emails by week, newest last", () => {
  const at = (days: number) => emails(1, { date: NOW - days * DAY })[0];
  const weeks = weeklyCounts([at(0), at(6), at(8), at(83), at(85)], NOW);
  expect(weeks).toEqual([1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2]);
});

it("gives a sender a few days to stop", () => {
  expect(stillEmailing(NOW, null)).toBe(false);
  expect(stillEmailing(NOW, NOW + 4 * DAY)).toBe(false);
  expect(stillEmailing(NOW, NOW + 6 * DAY)).toBe(true);
});

it("gives each mailing list its own, newest link", () => {
  const [fern] = find([
    ...emails(1, { date: NOW - 9 * DAY, listUnsubscribe: "<https://fern.com/old>" }),
    ...emails(1, { date: NOW - DAY, listUnsubscribe: "<https://fern.com/new>" }),
    ...emails(1, { address: "deals@fern.com", listId: "Fern Deals <deals.fern.com>", listUnsubscribe: "<https://fern.com/deals>" }),
  ]);
  expect(fern.lists.map((list) => [list.title, "url" in list.method && list.method.url])).toEqual([
    [null, "https://fern.com/new"],
    ["Fern Deals", "https://fern.com/deals"],
  ]);
});

it("treats a new List-Id on every email as one list", () => {
  const records = Array.from({ length: 6 }, (_, i) => emails(1, { listId: `<campaign-${i}>` })[0]);
  expect(find(records)[0].lists).toHaveLength(1);
});

it("isn't thrown off by one email with a very old date", () => {
  const [fern] = find([...emails(60), ...emails(1, { date: Date.UTC(1999, 0) })]);
  expect(fern.perMonth).toBeGreaterThan(15);
});

it("sorts by least interacted, busiest first when level", () => {
  const items = find([
    ...emails(3, { name: "Quiet", address: "a@quiet.com" }),
    ...emails(30, { name: "Loud", address: "a@loud.com" }),
    ...emails(5, { name: "Read", address: "a@read.com", unread: false }),
  ]);
  expect(sortSubscriptions(items, "least").map((item) => item.name)).toEqual(["Loud", "Quiet", "Read"]);
});

it("describes time plainly", () => {
  expect([7, 30, 91].map((days) => describeWindow(days * DAY))).toEqual(["7 days", "4 weeks", "3 months"]);
});

it("selects, keeps and part-selects", () => {
  const [fern] = find([...emails(3), ...emails(2, { address: "deals@fern.com" })]);
  const all = setSelected(NO_PICKS, [fern], true);
  expect(selectionOf(all, fern)).toBe("all");
  expect(selectionOf(toggleList(all, fern, fern.lists[0].id), fern)).toBe("some");
  const kept = setKept(all, fern, true);
  expect(selectionOf(kept, fern)).toBe("none");
  expect(setSelected(kept, [fern], true).kept.size).toBe(0);
});

it("says how often they write in the unit that fits", () => {
  expect([152, 30.4, 9, 2, 0.4].map(describePace)).toEqual(["5 a day", "1 a day", "2 a week", "2 a month", "less than 1 a month"]);
});
