import { beforeEach, expect, it, vi } from "vitest";

import { addToTotals, clearTotals, NO_TOTALS, readTotals, watchTotals } from "./totals";
import { composeLink } from "./unsubscribe";

beforeEach(() => clearTotals());

it("adds up, tells listeners, and clears", () => {
  const listener = vi.fn();
  const stop = watchTotals(listener);
  addToTotals({ requests: 2, sent: 1 });
  addToTotals({ sent: 1, fewerPerMonth: 7.5 });
  expect(readTotals()).toEqual({ ...NO_TOTALS, requests: 2, sent: 2, fewerPerMonth: 7.5 });
  expect(readTotals()).toBe(readTotals());
  clearTotals();
  expect(readTotals()).toEqual(NO_TOTALS);
  expect(window.localStorage.length).toBe(0);
  expect(listener).toHaveBeenCalledTimes(3);
  stop();
});

it.each(["nonsense", "null", '{"sent":"9","failed":-1,"requests":null}'])(
  "ignores damaged totals: %s",
  (text) => {
    window.localStorage.setItem("bulk-unsubscribe-totals", text);
    expect(readTotals()).toEqual(NO_TOTALS);
  },
);

it("fills in an email from the sender's link", () => {
  const params = new URL(composeLink("mailto:leave%2B1@a.com?subject=Stop%20it&Body=id%3D5")).searchParams;
  expect([params.get("to"), params.get("su"), params.get("body")]).toEqual(["leave+1@a.com", "Stop it", "id=5"]);
  expect(new URL(composeLink("mailto:x@a.com")).searchParams.get("su")).toBe("Unsubscribe");
});
