import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { gmailGet, type GmailContext } from "./api";
import { parseAddresses, parseFrom } from "./headers";
import { PauseGate } from "./pause";
import { RateLimiter } from "./rate-limit";
import { coverageOf, scanMailbox, takeTurns, toRecord } from "./scan";

let context: GmailContext;
let controller: AbortController;
const onWaiting = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  onWaiting.mockReset();
  controller = new AbortController();
  context = {
    getToken: async () => "tok",
    limiter: new RateLimiter(1e9, 1e9),
    gate: new PauseGate(),
    signal: controller.signal,
    onWaiting,
  };
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const get = () => gmailGet(context, "messages/1", [], 20);

it("waits and tries again when Gmail says slow down", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response("{}", { status: 429 }))
    .mockResolvedValueOnce(new Response('{"reason":"userRateLimitExceeded"}', { status: 403 }))
    .mockResolvedValueOnce(Response.json({ ok: 1 }));
  vi.stubGlobal("fetch", fetch);
  const result = get();
  await vi.advanceTimersByTimeAsync(900);
  expect(fetch).toHaveBeenCalledTimes(1); // at least a second, as Google asks
  await vi.runAllTimersAsync();
  await expect(result).resolves.toEqual({ ok: 1 });
  expect(onWaiting.mock.calls).toEqual([[true], [true], [false]]);
});

it.each([
  [401, "{}", "signed-out", 2],
  [403, "dailyLimitExceeded", "daily-limit", 1],
  [400, "{}", "unknown", 1],
  [503, "{}", "busy", 6],
])("gives up on a %s reply (%s)", async (status, body, problem, tries) => {
  const fetch = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", fetch);
  const result = expect(get()).rejects.toMatchObject({ problem });
  await vi.runAllTimersAsync();
  await result;
  expect(fetch).toHaveBeenCalledTimes(tries);
});

it("never spends more than Gmail's 6,000 units in any minute", async () => {
  const limiter = new RateLimiter();
  const times: number[] = [];
  const start = Date.now();
  const work = Promise.all(
    Array.from({ length: 700 }, async () => {
      await limiter.take(20, controller.signal);
      times.push(Date.now() - start);
    }),
  );
  await vi.runAllTimersAsync();
  await work;
  for (const time of times) {
    const units = times.filter((t) => t >= time && t < time + 60_000).length * 20;
    expect(units).toBeLessThanOrEqual(6000);
  }
});

it("reads pages by label, never searches, and asks for only the agreed headers", async () => {
  const urls: URL[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      urls.push(url);
      const label = url.searchParams.get("labelIds");
      if (!label) {
        const sent = url.pathname.endsWith("s1");
        const headers = sent
          ? [{ name: "To", value: "Pal <Pal@x.com>, b@y.com" }]
          : [
              { name: "From", value: "Shop <hi@shop.com>" },
              { name: "List-Unsubscribe", value: "<https://shop.com/u>" },
            ];
        return Response.json({ id: url.pathname.split("/").at(-1), payload: { headers } });
      }
      if (label === "SENT") return Response.json({ messages: [{ id: "s1" }] });
      if (label !== "CATEGORY_PROMOTIONS") return Response.json({});
      return url.searchParams.has("pageToken")
        ? Response.json({ messages: [{ id: "p2" }] })
        : Response.json({ messages: [{ id: "p1" }], nextPageToken: "next" });
    }),
  );

  const onTotal = vi.fn();
  const emails: string[] = [];
  const wroteTo: string[] = [];
  const scan = scanMailbox(context, { includePersonal: true, seen: new Set<string>(), limit: 1000 }, {
    onListing: () => {},
    onTotal,
    onChecked: (_id, email, to) => {
      if (email) emails.push(email.id);
      wroteTo.push(...to);
    },
  });
  await vi.runAllTimersAsync();
  await scan;

  expect(onTotal).toHaveBeenCalledWith({ batch: 3, mailbox: 2, before: 0 });
  expect(emails.sort()).toEqual(["p1", "p2"]);
  expect(wroteTo).toEqual(["pal@x.com", "b@y.com"]);
  expect(urls.some((url) => url.searchParams.has("q") || url.href.includes("tok&"))).toBe(false);
  const read = urls.filter((url) => !url.searchParams.has("labelIds"));
  for (const url of read) {
    expect(url.searchParams.get("format")).toBe("metadata");
    expect(url.searchParams.get("fields")).toBe("id,labelIds,payload/headers");
    expect(url.searchParams.getAll("metadataHeaders")).toEqual(
      url.pathname.endsWith("s1")
        ? ["To"]
        : ["From", "Subject", "Date", "List-Id", "List-Unsubscribe", "List-Unsubscribe-Post"],
    );
  }
});

it("stops at once when asked", async () => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
  context.limiter = new RateLimiter(1, 0);
  const result = expect(get()).rejects.toMatchObject({ name: "AbortError" });
  controller.abort();
  await result;
  expect(fetch).not.toHaveBeenCalled();
});

it("takes turns between lists and counts shared emails once", () => {
  expect(takeTurns([["a", "b", "c"], [], ["b", "d", "a", "e"]], 4)).toEqual(["a", "b", "c", "d"]);
  expect(takeTurns([["a"], ["a"]], 10)).toEqual(["a"]);
});

it("knows whether anything new was missed", () => {
  const known = { A: ["a3", "a2"] };
  const check = (ids: string[], checked: string[], before?: Record<string, string[]>) => {
    const { caughtUp, restarted } = coverageOf({ A: ids }, new Set(checked), before);
    return { caughtUp, restarted };
  };
  const all = ["a5", "a4", "a3", "a2", "a1"];
  expect(check(all, ["a5", "a4", "a3"], known)).toEqual({ caughtUp: true, restarted: false });
  expect(check(all, ["a5", "a3"], known)).toEqual({ caughtUp: false, restarted: false });
  expect(check(["a5", "a4", "a2"], ["a5", "a4"], known)).toEqual({ caughtUp: true, restarted: false }); // a3 was deleted
  expect(check(all, ["a5"])).toEqual({ caughtUp: true, restarted: true }); // the first check
  expect(check(all, all)).toEqual({ caughtUp: true, restarted: false });
  const dateOf = (id: string) => Number(id.slice(1)) * 100;
  const reach = (checked: string[]) => coverageOf({ A: all }, new Set(checked), {}, dateOf).reach;
  expect(reach(["a1"])).toBe(Infinity); // the newest wasn't checked, so nothing is certain
  expect(reach(all)).toBe(0);
  expect(coverageOf({ A: ["b9", ...all] }, new Set(["b9"]), {}, () => 700).reach).toBe(700);
});

it("reads names and addresses safely", () => {
  expect(parseFrom('"Shop, Inc" <Hi@Shop.com>')).toEqual({ name: "Shop, Inc", address: "hi@shop.com" });
  expect(parseFrom("hi@shop.com")).toEqual({ name: "", address: "hi@shop.com" });
  expect(parseFrom('"support@bank.com" <x@evil.com>')?.address).toBe("x@evil.com");
  expect(parseFrom("=?UTF-8?B?Q2Fmw6k=?= <a@b.co>")?.name).toBe("Café");
  expect(parseFrom("=?utf-8?q?Caf=C3=A9_Bar?= <a@b.co>")?.name).toBe("Café Bar");
  expect(parseFrom("nobody")).toBeNull();
  expect(parseAddresses('"A, B" <a@x.com>, c@y.com')).toEqual(["a@x.com", "c@y.com"]);
});

it("leaves out mail you sent, and copes with a bad date", () => {
  const headers = [
    { name: "from", value: "a@x.com" },
    { name: "Date", value: "not a date" },
    { name: "List-Unsubscribe", value: "<mailto:u@x.com>" },
  ];
  expect(toRecord({ id: "1", labelIds: ["SENT", "INBOX"], payload: { headers } })).toBeNull();
  expect(toRecord({ id: "1", labelIds: ["UNREAD"], payload: { headers } })).toMatchObject({
    date: null,
    unread: true,
  });
});

it("skips people's messages, which have no unsubscribe details", () => {
  const headers = [{ name: "From", value: "Pal <pal@x.com>" }];
  expect(toRecord({ id: "1", labelIds: ["INBOX"], payload: { headers } })).toBeNull();
});

it("never opens the main inbox or sent mail unless asked", async () => {
  const fetch = vi.fn<(url: string) => Promise<Response>>(async () => Response.json({}));
  vi.stubGlobal("fetch", fetch);
  const scan = scanMailbox(context, { includePersonal: false, seen: new Set<string>(), limit: 1000 }, { onListing: () => {}, onTotal: vi.fn(), onChecked: vi.fn() });
  await vi.runAllTimersAsync();
  await scan;
  const labels = fetch.mock.calls.map(([url]) => new URL(url).searchParams.get("labelIds"));
  expect(labels.sort()).toEqual([
    "CATEGORY_FORUMS",
    "CATEGORY_PROMOTIONS",
    "CATEGORY_SOCIAL",
    "CATEGORY_UPDATES",
  ]);
});

it("reads nothing while paused, then carries on", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ ok: 1 })));
  context.gate.pause();
  const result = get();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fetch).not.toHaveBeenCalled();
  context.gate.resume();
  await vi.runAllTimersAsync();
  await expect(result).resolves.toEqual({ ok: 1 });
});

it("can be stopped while paused", async () => {
  context.gate.pause();
  const result = expect(get()).rejects.toMatchObject({ name: "AbortError" });
  controller.abort();
  await result;
});

it("asks for new access once when Gmail refuses the old one, then carries on", async () => {
  const getToken = vi.fn(async (fresh?: boolean) => (fresh ? "new" : "old"));
  context.getToken = getToken;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) =>
      new Headers(init.headers).get("authorization") === "Bearer new"
        ? Response.json({ ok: 1 })
        : new Response("{}", { status: 401 }),
    ),
  );
  await expect(get()).resolves.toEqual({ ok: 1 });
  expect(getToken.mock.calls).toEqual([[false], [true]]);
});

it("continues with the next batch, newest first, and never checks an email twice", async () => {
  let mailbox = ["m5", "m4", "m3", "m2", "m1"];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      const label = url.searchParams.get("labelIds");
      if (label) return Response.json({ messages: label === "CATEGORY_PROMOTIONS" ? mailbox.map((id) => ({ id })) : [] });
      return Response.json({ id: url.pathname.split("/").at(-1) });
    }),
  );
  const seen = new Set<string>();
  const batch = async () => {
    const ids: string[] = [];
    const onTotal = vi.fn();
    const scan = scanMailbox(context, { includePersonal: false, seen, limit: 2 }, { onListing: () => {}, onTotal, onChecked: (id) => ids.push(id) });
    await vi.runAllTimersAsync();
    await scan;
    for (const id of ids) seen.add(id);
    return { ids: ids.sort(), totals: onTotal.mock.calls[0][0] };
  };
  expect(await batch()).toEqual({ ids: ["m4", "m5"], totals: { batch: 2, mailbox: 5, before: 0 } });
  mailbox = ["m6", ...mailbox]; // new mail arrives
  expect(await batch()).toEqual({ ids: ["m3", "m6"], totals: { batch: 2, mailbox: 6, before: 2 } });
  expect((await batch()).ids).toEqual(["m1", "m2"]);
  expect(await batch()).toEqual({ ids: [], totals: { batch: 0, mailbox: 6, before: 6 } });
});
