import { expect, it } from "vitest";

import { buildCsp, isLocalHost } from "./security";

it.each(["localhost", "localhost:3000", "127.0.0.1:3000", "[::1]:3000"])("allows %s", (host) => {
  expect(isLocalHost(host)).toBe(true);
});

it.each([null, "", "evil.com", "localhost.evil.com", "evil.com:3000", "localhost:3000@evil.com"])(
  "refuses %s",
  (host) => expect(isLocalHost(host)).toBe(false),
);

it("never allows inline or eval scripts outside development", () => {
  const scripts = buildCsp("abc", false).split("; ").find((d) => d.startsWith("script-src"));
  expect(scripts).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
});
