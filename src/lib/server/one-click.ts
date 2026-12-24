/**
 * Sends one-click unsubscribe requests (RFC 8058). The links come from emails,
 * so they are treated as hostile. Never log anything here: the links are private.
 */
import { lookup } from "node:dns/promises";
import { request } from "node:https";

import type { OneClickResult } from "../one-click-result";
import { isPublicAddress } from "./addresses";

const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 3;
const BODY = "List-Unsubscribe=One-Click";

interface Reply {
  status: number;
  location: string | null;
}

export interface Network {
  resolve: (host: string) => Promise<string[]>;
  send: (url: URL, address: string, method: "POST" | "GET", signal: AbortSignal) => Promise<Reply>;
}

const realNetwork: Network = {
  resolve: async (host) => (await lookup(host, { all: true })).map(({ address }) => address),
  send: (url, address, method, signal) =>
    new Promise((resolve, reject) => {
      const family = address.includes(":") ? 6 : 4;
      const req = request(
        url,
        {
          method,
          signal,
          agent: false,
          // Connects to the address that was checked. Looking the name up again
          // could give a different, private one.
          lookup: (_host, options, done) =>
            options.all ? done(null, [{ address, family }]) : done(null, address, family),
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; one-click-unsubscribe)",
            ...(method === "POST" && {
              "Content-Type": "application/x-www-form-urlencoded",
              "Content-Length": Buffer.byteLength(BODY),
            }),
          },
        },
        (response) => {
          resolve({ status: response.statusCode ?? 0, location: response.headers.location ?? null });
          response.destroy(); // the page itself is never read
        },
      );
      req.on("error", reject);
      req.end(method === "POST" ? BODY : undefined);
    }),
};

function parseTarget(value: string, base?: URL): URL | null {
  try {
    const url = new URL(value, base);
    const ok = url.protocol === "https:" && url.port === "" && !url.username && !url.password;
    return ok ? url : null;
  } catch {
    return null;
  }
}

/** Gives up when the signal does, even if the promise itself can't be stopped. */
function orAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });
}

export async function sendOneClick(
  link: string,
  network: Network = realNetwork,
  timeoutMs = TIMEOUT_MS,
): Promise<OneClickResult> {
  const signal = AbortSignal.timeout(timeoutMs);
  let url = parseTarget(link);
  let method: "POST" | "GET" = "POST";

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!url) return { status: "failed", reason: "unsafe" };
      const host = url.hostname.replace(/^\[|\]$/g, "");
      const addresses = await orAbort(network.resolve(host), signal);
      if (addresses.length === 0) return { status: "failed", reason: "unreachable" };
      if (!addresses.every(isPublicAddress)) return { status: "failed", reason: "unsafe" };
      const address = addresses.find((a) => !a.includes(":")) ?? addresses[0];

      const reply = await orAbort(network.send(url, address, method, signal), signal);
      if (reply.status >= 200 && reply.status < 300) return { status: "sent" };

      if ([301, 302, 303, 307, 308].includes(reply.status) && reply.location) {
        url = parseTarget(reply.location, url);
        // 303 means "that worked, now look at this page". The others mean "ask
        // over there", so the request has to be sent again.
        if (reply.status === 303) method = "GET";
        continue;
      }
      // After a redirect we can't tell whether the first request counted.
      if (hop > 0) return { status: "unclear" };
      return { status: "failed", reason: reply.status >= 500 ? "server-error" : "refused" };
    }
    return { status: "unclear" };
  } catch {
    return { status: "failed", reason: signal.aborted ? "timeout" : "unreachable" };
  }
}
