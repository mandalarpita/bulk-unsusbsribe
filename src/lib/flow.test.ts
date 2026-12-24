import { expect, it } from "vitest";

import { findFlow, layoutRows } from "./flow";
import type { EmailRecord } from "./gmail/scan";

const email = (id: string, address: string, category: string | null) =>
  ({ id, address, name: address, category }) as EmailRecord;

it("counts every email once on each side, and one dot per sender", () => {
  const flow = findFlow([
    email("1", "a@linkedin.com", "CATEGORY_SOCIAL"),
    email("2", "b@linkedin.com", "CATEGORY_UPDATES"),
    email("3", "hi@some-store.com", "CATEGORY_PROMOTIONS"),
    email("4", "x@example.org", null),
  ]);
  const sum = (items: { count: number }[]) => items.reduce((n, item) => n + item.count, 0);
  expect([sum(flow.tabs), sum(flow.categories), sum(flow.links)]).toEqual([4, 4, 4]);
  expect(flow.tabs.at(-1)).toEqual({ key: "main", count: 1 });
  expect(flow.categories.flatMap(({ dots }) => dots).map(({ count }) => count).sort()).toEqual([1, 1, 2]);
  expect(flow.latest.map(({ id }) => id)).toEqual(["1", "2", "3", "4"]);
});

it("gives equal counts equal thickness, and always leaves room for a label", () => {
  const sides = [[500, 0, 1, 0], [250, 250, 1, 0, 0, 0, 0, 0]];
  const [left, right] = layoutRows(sides, 440);
  expect(left[0].bar / 500).toBeCloseTo(right[0].bar / 250);
  for (const rows of [left, right]) {
    for (const row of rows) expect(row.height).toBeGreaterThanOrEqual(42);
    const last = rows.at(-1)!;
    expect(last.top + last.height).toBeLessThanOrEqual(441);
  }
  expect(layoutRows([[0, 0], [0]], 340).flat().every(({ bar }) => bar === 0)).toBe(true);
});
