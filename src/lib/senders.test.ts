import { expect, it } from "vitest";

import type { EmailRecord } from "./gmail/scan";
import { groupSenders, initials, senderKey } from "./senders";

const email = (address: string, name = "", date: number | null = null, unread = false) =>
  ({ address, name, date, unread }) as EmailRecord;

it("groups a company's addresses, but keeps people and newsletters apart", () => {
  expect(senderKey("a@mail.shop.co.uk")).toBe("shop.co.uk");
  expect(senderKey("b@shop.co.uk")).toBe("shop.co.uk");
  expect(senderKey("pal@gmail.com")).toBe("pal@gmail.com");
  expect(senderKey("one@substack.com")).not.toBe(senderKey("two@substack.com"));
});

it("counts emails, unread and the last one received, fullest first", () => {
  const [first, second] = groupSenders([
    email("x@one.com", "One", 5),
    email("a@two.com", "Two", 10, true),
    email("b@news.two.com", "Two", 30),
    email("c@two.com", "Two Deals", null, true),
  ]);
  expect(first).toMatchObject({ key: "two.com", name: "Two", unread: 2, lastReceived: 30 });
  expect(first.emails).toHaveLength(3);
  expect(second.key).toBe("one.com");
});

it("makes initials", () => {
  expect(["The Daily News", "Figma", "—", "Élan vital"].map(initials)).toEqual(["TD", "FI", "?", "ÉV"]);
});
