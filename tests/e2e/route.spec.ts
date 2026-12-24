import { expect, test } from "@playwright/test";

const origin = "http://localhost:3100";
const json = { "content-type": "application/json" };
const data = JSON.stringify({ url: "https://127.0.0.1/" });

test("the route answers only this app's own page", async ({ request }) => {
  const post = async (headers: Record<string, string>, body = data) =>
    (await request.post("/api/unsubscribe", { headers: { ...json, ...headers }, data: body })).status();

  expect(await post({})).toBe(403);
  expect(await post({ origin: "https://evil.example" })).toBe(403);
  expect(await post({ origin: "http://localhost:3000" })).toBe(403);
  expect(await post({ origin, host: "evil.example" })).toBe(403);
  expect(await post({ origin, "sec-fetch-site": "cross-site" })).toBe(403);
  expect(await post({ origin, "content-type": "text/plain" })).toBe(415);
  expect(await post({ origin, authorization: "Bearer x" })).toBe(400);
  expect(await post({ origin }, "nope")).toBe(400);
  expect(await post({ origin }, JSON.stringify({ url: "x".repeat(20_000) }))).toBe(413);
  expect((await request.get("/api/unsubscribe")).status()).toBe(405);
});

test("the route won't contact this computer or the local network", async ({ request }) => {
  for (const url of ["https://127.0.0.1/", "https://localhost/", "https://[::1]/", "http://example.com/", "file:///etc/passwd"]) {
    const response = await request.post("/api/unsubscribe", { headers: { ...json, origin }, data: JSON.stringify({ url }) });
    expect(await response.json()).toEqual({ status: "failed", reason: "unsafe" });
  }
});
