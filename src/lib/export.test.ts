import { expect, it } from "vitest";

import { toCsv, type Request } from "./export";
import type { EmailRecord } from "./gmail/scan";
import { findSubscriptions } from "./subscriptions";

const NOW = new Date(2026, 5, 30, 12).getTime();

const email = (id: string, name: string, address: string): EmailRecord => ({
  id,
  name,
  address,
  subject: "Hello",
  date: new Date(2026, 5, 9, 12).getTime(),
  unread: true,
  starred: false,
  important: false,
  category: "CATEGORY_PROMOTIONS",
  listId: null,
  listUnsubscribe: "<https://fern.com/secret-link>",
  listUnsubscribePost: "List-Unsubscribe=One-Click",
});

it("lists every sender and request, safely for a spreadsheet", () => {
  const items = findSubscriptions(
    [email("1", 'Fern, "the" shop', "hi@fern.com"), email("2", "=HYPERLINK(1)", "a@moss.com")],
    new Set(),
    new Set(),
    NOW,
  );
  const fern = items.find((item) => item.key === "fern.com")!;
  const request: Request = { list: fern.lists[0], sender: fern, status: "sent", at: NOW };
  const gone: Request = {
    list: { ...fern.lists[0], id: "old", address: "old@tide.com" },
    sender: { key: "tide.com", name: "Tide" },
    status: "failed",
    at: NOW,
  };
  const csv = toCsv(
    items,
    new Map([[fern.lists[0].id, request], ["old", gone]]),
    new Map([[fern.lists[0].id, { name: "stopped", since: NOW }]]),
    { selected: new Set(), kept: new Set(["moss.com"]) },
  );
  const lines = csv.trimEnd().split("\r\n");
  expect(lines).toHaveLength(4);
  const line = (address: string) => lines.find((text) => text.includes(address))!;
  expect(line("hi@fern.com")).toMatch(/^"Fern, ""the"" shop",hi@fern\.com,.*,2026-06-09,2026-06-09,,Stopped,2026-06-30,One click$/);
  expect(line("a@moss.com")).toMatch(/^'=HYPERLINK\(1\),.*,Keep,,,One click$/);
  expect(line("old@tide.com")).toMatch(/^Tide,.*,Failed,2026-06-30,One click$/); // kept after starting over
  expect(csv).not.toContain("secret-link");
});
