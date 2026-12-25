import { expect, it } from "vitest";

import type { EmailRecord } from "./gmail/scan";
import { findSubscriptions } from "./subscriptions";
import { quietTime, trackRequests, type Asked, type Covered } from "./tracking";

const DAY = 86_400_000;
const ASKED = Date.UTC(2026, 0, 1);
const day = (n: number) => ASKED + n * DAY;
let next = 0;

const email = (at: number, more: Partial<EmailRecord> = {}): EmailRecord => ({
  id: String(next++),
  name: "Fern",
  address: "hi@fern.com",
  subject: "Hello",
  date: day(at),
  unread: true,
  starred: false,
  important: false,
  category: "CATEGORY_PROMOTIONS",
  listId: null,
  listUnsubscribe: "<https://fern.com/u>",
  listUnsubscribePost: "List-Unsubscribe=One-Click",
  ...more,
});

const ask = (perMonth = 30.4, more: Partial<Asked> = {}): Asked => ({
  list: { id: "hi@fern.com ", address: "hi@fern.com", perMonth },
  sender: { key: "fern.com" },
  at: ASKED,
  ...more,
});

function track(records: EmailRecord[], checkedTo: number | null, now: number, asked = [ask()], from = 0) {
  const ids = new Set(asked.map(({ list }) => list.id));
  const covered: Covered | null = checkedTo === null ? null : { from, at: day(checkedTo) };
  const result = trackRequests(asked, ids, findSubscriptions(records, new Set(), ids, day(now)), covered, day(now));
  return { stage: result.stages.get(asked[0].list.id), ...result };
}

it("waits as long as each sender's own pace needs", () => {
  const wait = (perMonth: number, dates?: number[]) => Math.round(quietTime(perMonth, dates) / DAY);
  // 5 a day, daily, weekly, twice a month, monthly, unknown
  expect([152, 30.4, 4.34, 2, 1, 0].map((pace) => wait(pace))).toEqual([1, 2, 14, 30, 60, 60]);
  expect(wait(30.4, [day(-20), day(-10), day(-9)])).toBe(10); // often, but in bursts
});

it("knows within a day for someone who wrote all day, and not for someone who rarely does", () => {
  const busy = Array.from({ length: 24 }, (_, i) => email(-i / 8));
  expect(track(busy, 0.5, 0.5, [ask(240)]).stage).toMatchObject({ name: "waiting", quiet: DAY / 2, progress: 0.5 });
  expect(track(busy, 1.1, 1.1, [ask(240)]).stage).toEqual({ name: "stopped", since: ASKED });
  expect(track([email(-3), email(-18)], 20, 20, [ask(2)]).stage).toMatchObject({ name: "waiting", due: false });
  expect(track([email(-3), email(-18)], 31, 31, [ask(2)]).stage?.name).toBe("stopped");
});

it("only says stopped once emails up to that day were checked", () => {
  const before = [email(-3), email(-2), email(2)]; // one more in the first days is normal
  expect(track(before, 3, 3).stage).toMatchObject({ name: "waiting", by: day(4), due: false });
  expect(track(before, 3, 40).stage).toMatchObject({ name: "waiting", due: true });
  expect(track(before, 5, 40).stage).toEqual({ name: "stopped", since: day(2) });
});

it("starts the wait again when there's a gap in what was checked", () => {
  expect(track([], 21, 21, [ask()], day(20)).stage).toMatchObject({ name: "waiting", by: day(22), quiet: DAY });
});

it("notices emails that keep coming, even after they had stopped", () => {
  expect(track([email(-3), email(9)], 10, 10).stage).toMatchObject({ name: "still", lastEmail: day(9) });
  expect(track([email(50)], 60, 60, [ask(30.4, { stopped: true })]).stage?.name).toBe("still");
  // One more in the first days, after they seemed to have stopped.
  const asked = [ask(30.4, { stopped: true, quietSince: ASKED })];
  expect(track([email(3)], 3.5, 3.5, asked).stage?.name).toBe("waiting");
});

it("remembers who stopped after starting over", () => {
  expect(track([], null, 40, [ask(30.4, { stopped: true })]).stage?.name).toBe("stopped");
  const asked = [ask(30.4, { stopped: true, quietSince: day(3) })];
  expect(track([], null, 40, asked).stage).toEqual({ name: "stopped", since: day(3) });
});

it("treats a renamed list at the same address as still emailing", () => {
  const { stage, newAddresses } = track([email(-3), email(9, { listId: "<new.fern.com>" })], 10, 10);
  expect(stage?.name).toBe("still");
  expect(newAddresses.size).toBe(0);
});

it("flags the same company on a new address, once", () => {
  const second = ask(30.4, { list: { id: "deals@fern.com ", address: "deals@fern.com", perMonth: 9 }, at: day(1) });
  const { newAddresses, stage } = track([email(-3), email(4, { address: "news@fern.com" })], 20, 20, [ask(), second]);
  expect([...newAddresses].map(([id, { list }]) => [id, list.address])).toEqual([["deals@fern.com ", "news@fern.com"]]);
  expect(stage?.name).toBe("stopped"); // the list they asked about did stop
});

it.each([
  ["known before asking", [email(-3, { address: "news@fern.com" }), email(4, { address: "news@fern.com" })]],
  ["receipts", [email(4, { address: "receipts@fern.com" })]],
  ["another company", [email(4, { address: "news@moss.com" })]],
])("doesn't flag: %s", (_why, records) => {
  expect(track(records, 20, 20).newAddresses.size).toBe(0);
});
