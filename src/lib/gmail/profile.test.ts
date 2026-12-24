import { afterEach, expect, it, vi } from "vitest";

import { getProfile } from "./profile";

afterEach(() => vi.unstubAllGlobals());

const reply = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })));

it("sends the token to Gmail in a header, never in the address", async () => {
  reply(200, { emailAddress: "me@example.com", messagesTotal: 3 });
  await expect(getProfile("tok")).resolves.toEqual({ emailAddress: "me@example.com", messagesTotal: 3 });
  const [url, init] = vi.mocked(fetch).mock.calls[0];
  expect(new URL(String(url)).origin).toBe("https://gmail.googleapis.com");
  expect(String(url)).not.toContain("tok");
  expect(init?.headers).toEqual({ Authorization: "Bearer tok" });
});

it.each([
  [403, { error: { errors: [{ reason: "accessNotConfigured" }] } }, "api-disabled"],
  [403, { error: { errors: [{ reason: "rateLimitExceeded" }] } }, "rate-limited"],
  [403, { error: { errors: [{ reason: "insufficientPermissions" }] } }, "scope-missing"],
  [429, {}, "rate-limited"],
  [500, {}, "unknown"],
])("explains a %s reply", async (status, body, problem) => {
  reply(status, body);
  await expect(getProfile("tok")).rejects.toMatchObject({ problem });
});

it("explains being offline", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
  await expect(getProfile("tok")).rejects.toMatchObject({ problem: "network" });
});
