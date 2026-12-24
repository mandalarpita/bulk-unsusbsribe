// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GET as callback } from "@/app/api/google/callback/route";
import { GET as connect } from "@/app/api/google/connect/route";
import { POST as disconnect } from "@/app/api/google/disconnect/route";
import { POST as token } from "@/app/api/google/token/route";
import { GMAIL_SCOPE } from "@/lib/google/auth";
import { open, seal } from "./session-cookie";

const HOST = "localhost:3000";
let google: (url: string, body: URLSearchParams) => Response;
const calls: { url: string; body: URLSearchParams }[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("GOOGLE_CLIENT_ID", "test.apps.googleusercontent.com");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "GOCSPX-test-secret");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: { body: URLSearchParams }) => {
      calls.push({ url, body: init.body });
      return google(url, init.body);
    }),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const ask = (path: string, headers: Record<string, string> = {}, method = "GET") =>
  new Request(`http://${HOST}${path}`, { method, headers: { host: HOST, ...headers } });
const post = (path: string, cookie = "", headers: Record<string, string> = {}) =>
  ask(path, { origin: `http://${HOST}`, cookie, ...headers }, "POST");
/** The cookies a browser would send back. */
const jar = (response: Response) =>
  response.headers
    .getSetCookie()
    .filter((cookie) => !cookie.includes("Max-Age=0"))
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

const idToken = `x.${Buffer.from(
  JSON.stringify({ name: "Sam", picture: "https://lh3.googleusercontent.com/a/photo" }),
).toString("base64url")}.x`;
const granted = {
  access_token: "short",
  refresh_token: "lasting",
  scope: `openid ${GMAIL_SCOPE}`,
  id_token: idToken,
};

async function signIn(reply: object = granted) {
  google = () => Response.json(reply);
  const start = await connect(ask("/api/google/connect"));
  const to = new URL(start.headers.get("location")!);
  const state = to.searchParams.get("state");
  const back = await callback(ask(`/api/google/callback?code=abc&state=${state}`, { cookie: jar(start) }));
  return { to, back };
}

it("asks Google for lasting access with only the metadata permission", async () => {
  const { to } = await signIn();
  expect(to.origin).toBe("https://accounts.google.com");
  expect(to.searchParams.get("scope")).toBe(`openid profile ${GMAIL_SCOPE}`);
  expect(to.searchParams.get("access_type")).toBe("offline");
  expect(to.searchParams.get("prompt")).toBe("select_account consent");
  expect(to.searchParams.get("redirect_uri")).toBe(`http://${HOST}/api/google/callback`);
  expect(to.href).not.toContain("test-secret");
});

it("keeps the connection in a cookie that scripts and other people can't read", async () => {
  const { back } = await signIn();
  expect(back.headers.get("location")).toBe("/");
  const cookie = back.headers.getSetCookie().find((c) => c.startsWith("bulk-unsubscribe="))!;
  expect(cookie).toMatch(/HttpOnly; SameSite=Strict/);
  expect(cookie).not.toContain("lasting");
  expect(Buffer.from(cookie.split(/[=;]/)[1], "base64url").toString("latin1")).not.toContain("lasting");

  google = () => Response.json({ access_token: "fresh", expires_in: 3599 });
  const reply = await token(post("/api/google/token", jar(back)));
  const text = await reply.text();
  expect(JSON.parse(text)).toEqual({
    token: "fresh",
    expiresInMs: 3_599_000,
    name: "Sam",
    picture: "https://lh3.googleusercontent.com/a/photo",
  });
  expect(text).not.toContain("lasting");
  expect(calls.at(-1)!.body.get("refresh_token")).toBe("lasting");
});

it("looks up the photo when the sign-in reply had none", async () => {
  const cookie = jar((await signIn({ ...granted, id_token: undefined })).back);
  const picture = "https://lh3.googleusercontent.com/a/late";
  google = (url) => Response.json(url.includes("userinfo") ? { name: "Sam", picture } : { access_token: "fresh" });
  expect(await (await token(post("/api/google/token", cookie))).json()).toMatchObject({ name: "Sam", picture });
  // Only Google's own picture address is ever shown.
  google = (url) =>
    Response.json(url.includes("userinfo") ? { picture: "https://evil.example/a" } : { access_token: "fresh" });
  expect(await (await token(post("/api/google/token", cookie))).json()).toMatchObject({ picture: null });
});

it("refuses a sign-in it didn't start", async () => {
  google = () => Response.json(granted);
  const start = await connect(ask("/api/google/connect"));
  for (const cookie of ["", jar(start)]) {
    const back = await callback(ask("/api/google/callback?code=abc&state=wrong", { cookie }));
    expect(back.headers.get("location")).toBe("/?problem=unknown");
    expect(jar(back)).toBe("");
  }
  expect(calls).toEqual([]);
});

it("gives access back when the Gmail permission was unticked", async () => {
  const { back } = await signIn({ ...granted, scope: "openid" });
  expect(back.headers.get("location")).toBe("/?problem=scope-missing");
  expect(jar(back)).toBe("");
  expect(calls.at(-1)!.url).toMatch(/revoke$/);
});

it("explains a wrong secret", async () => {
  const { back } = await signIn({ error: "invalid_client" });
  expect(back.headers.get("location")).toBe("/?problem=bad-secret");
});

it("tells signed out, never connected and offline apart", async () => {
  const cookie = jar((await signIn()).back);
  expect((await token(post("/api/google/token"))).status).toBe(204);
  expect((await token(post("/api/google/token", "bulk-unsubscribe=tampered"))).status).toBe(204);

  google = () => {
    throw new TypeError("offline");
  };
  const offline = await token(post("/api/google/token", cookie));
  expect(offline.status).toBe(502);
  expect(offline.headers.getSetCookie()).toEqual([]); // still connected
  expect(await offline.json()).toEqual({ problem: "network" });

  google = () => Response.json({ error: "invalid_grant" }, { status: 400 });
  const ended = await token(post("/api/google/token", cookie));
  expect(ended.status).toBe(401);
  expect(ended.headers.getSetCookie()[0]).toMatch(/Max-Age=0/);
});

it("disconnects: removes access at Google and always forgets the cookie", async () => {
  const cookie = jar((await signIn()).back);
  for (const [status, removed] of [[200, true], [503, false]] as const) {
    google = () => new Response("{}", { status });
    const reply = await disconnect(post("/api/google/disconnect", cookie));
    expect(await reply.json()).toEqual({ removed });
    expect(calls.at(-1)!.body.get("token")).toBe("lasting");
    expect(reply.headers.getSetCookie()[0]).toMatch(/^bulk-unsubscribe=;.*Max-Age=0/);
  }
});

it("answers only this app's own page", async () => {
  const cookie = jar((await signIn()).back);
  calls.length = 0;
  for (const headers of [
    { origin: "https://evil.example" },
    { origin: "http://localhost:4000" },
    { "sec-fetch-site": "cross-site" },
  ] as Record<string, string>[]) {
    expect((await token(post("/api/google/token", cookie, headers))).status).toBe(403);
    expect((await disconnect(post("/api/google/disconnect", cookie, headers))).status).toBe(403);
  }
  expect((await connect(ask("/api/google/connect", { "sec-fetch-site": "cross-site" }))).status).toBe(403);
  expect(calls).toEqual([]);
});

it("can't open a cookie sealed with another secret or for another use", () => {
  const sealed = seal({ a: 1 }, "one-secret", "session");
  expect(open(sealed, "one-secret", "session")).toEqual({ a: 1 });
  expect(open(sealed, "two-secret", "session")).toBeNull();
  expect(open(sealed, "one-secret", "sign-in")).toBeNull();
});
