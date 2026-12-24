// @vitest-environment node
import { expect, it, vi } from "vitest";

import { isPublicAddress } from "./addresses";
import { sendOneClick, type Network } from "./one-click";

const PUBLIC = "93.184.216.34";

function network(replies: [number, string?][], hosts: Record<string, string[]> = {}) {
  const send = vi.fn<Network["send"]>(async () => {
    const [status, location] = replies.shift() ?? [500];
    return { status, location: location ?? null };
  });
  return { resolve: async (host: string) => hosts[host] ?? [PUBLIC], send };
}

const calls = (net: ReturnType<typeof network>) =>
  net.send.mock.calls.map(([url, address, method]) => [method, url.href, address]);

it("sends one POST to the address it checked", async () => {
  const net = network([[202]]);
  expect(await sendOneClick("https://a.com/u?x=1", net)).toEqual({ status: "sent" });
  expect(calls(net)).toEqual([["POST", "https://a.com/u?x=1", PUBLIC]]);
});

it.each(["http://a.com", "https://a.com:8443/", "https://me:pw@a.com/", "ftp://a.com", "nope"])(
  "refuses %s",
  async (link) => {
    const net = network([[200]]);
    expect(await sendOneClick(link, net)).toEqual({ status: "failed", reason: "unsafe" });
    expect(net.send).not.toHaveBeenCalled();
  },
);

it("refuses a host if any of its addresses is private", async () => {
  const net = network([[200]], { "a.com": [PUBLIC, "192.168.1.1"] });
  expect(await sendOneClick("https://a.com/", net)).toEqual({ status: "failed", reason: "unsafe" });
  expect(net.send).not.toHaveBeenCalled();
});

it.each(["https://router.local/", "http://b.com/", "//router.local/x"])(
  "checks redirects the same way: %s",
  async (location) => {
    const net = network([[307, location], [200]], { "router.local": ["10.0.0.1"] });
    expect(await sendOneClick("https://a.com/", net)).toEqual({ status: "failed", reason: "unsafe" });
    expect(net.send).toHaveBeenCalledTimes(1);
  },
);

it("follows safe redirects, asking again unless the first request was done", async () => {
  const again = network([[301, "/b"], [200]]);
  expect(await sendOneClick("https://a.com/", again)).toEqual({ status: "sent" });
  expect(calls(again)[1][0]).toBe("POST");
  const done = network([[303, "/thanks"], [200]]);
  expect(await sendOneClick("https://a.com/", done)).toEqual({ status: "sent" });
  expect(calls(done)[1][0]).toBe("GET");
});

it("doesn't claim success it can't be sure of", async () => {
  expect(await sendOneClick("https://a.com/", network([[302, "/x"], [405]]))).toEqual({ status: "unclear" });
  const loop = network(Array.from({ length: 9 }, () => [302, "/x"]));
  expect(await sendOneClick("https://a.com/", loop)).toEqual({ status: "unclear" });
  expect(loop.send).toHaveBeenCalledTimes(4);
  expect(await sendOneClick("https://a.com/", network([[404]]))).toMatchObject({ reason: "refused" });
  expect(await sendOneClick("https://a.com/", network([[503]]))).toMatchObject({ reason: "server-error" });
});

it("gives up after a while", async () => {
  const slow = { resolve: async () => [PUBLIC], send: () => new Promise<never>(() => {}) };
  expect(await sendOneClick("https://a.com/", slow, 20)).toEqual({ status: "failed", reason: "timeout" });
});

it.each([
  "127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
  "224.0.0.1", "255.255.255.255", "::1", "::", "fe80::1", "fd00::1", "ff02::1", "::ffff:10.0.0.1",
  "64:ff9b::a00:1", "2002:a00:1::", "2001:db8::1", "nonsense",
])("treats %s as not public", (address) => expect(isPublicAddress(address)).toBe(false));

it.each([PUBLIC, "8.8.8.8", "2606:4700:4700::1111"])("treats %s as public", (address) =>
  expect(isPublicAddress(address)).toBe(true),
);
