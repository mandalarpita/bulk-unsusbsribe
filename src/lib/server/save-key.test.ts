// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { POST } from "@/app/api/setup/route";
import { readKeys } from "./google";

const HOST = "127.0.0.1:4870";
const KEY = { id: "123-abc.apps.googleusercontent.com", secret: "GOCSPX-test-secret" };
let home: string;

beforeEach(() => {
  home = mkdtempSync(path.join(tmpdir(), "bulk-unsubscribe-"));
  vi.stubEnv("BULK_UNSUBSCRIBE_HOME", path.join(home, "new"));
  vi.stubEnv("BULK_UNSUBSCRIBE_SHARED_KEY", "1");
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true });
});

const send = (body: unknown, origin = `http://${HOST}`) =>
  POST(new Request(`http://${HOST}/api/setup`, { method: "POST", headers: { host: HOST, origin }, body: JSON.stringify(body) }));

it("saves a key privately and uses it at once", async () => {
  expect(readKeys()).toBeNull();
  expect((await send(KEY)).status).toBe(204);
  const file = path.join(home, "new", "google-key.json");
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(KEY);
  if (process.platform !== "win32") expect(statSync(file).mode & 0o777).toBe(0o600);
  expect(readKeys()).toMatchObject(KEY);
  expect(process.env.BULK_UNSUBSCRIBE_SHARED_KEY).toBeUndefined();
});

it("refuses other websites and anything that isn't a key", async () => {
  expect((await send(KEY, "https://evil.com")).status).toBe(403);
  expect(await (await send({ ...KEY, id: "abc" })).json()).toEqual({ wrong: "id" });
  expect(await (await send({ ...KEY, secret: "a b\nX=1" })).json()).toEqual({ wrong: "secret" });
  expect((await send(null)).status).toBe(400);
  expect(readKeys()).toBeNull();
});

it("seals the cookie with a secret of this computer when there is one", () => {
  vi.stubEnv("GOOGLE_CLIENT_ID", KEY.id);
  vi.stubEnv("GOOGLE_CLIENT_SECRET", KEY.secret);
  expect(readKeys()?.cookieSecret).toBe(KEY.secret);
  vi.stubEnv("BULK_UNSUBSCRIBE_COOKIE_SECRET", "only-here");
  expect(readKeys()?.cookieSecret).toBe("only-here");
});
