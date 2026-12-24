/**
 * Gets a sender's logo from the sender's own website, so no logo service ever
 * learns who emails you. The domains come from emails, so they aren't trusted.
 */
import { lookup } from "node:dns/promises";
import { request } from "node:https";

import { getDomain } from "tldts";

import { isPublicAddress } from "./addresses";

const TIMEOUT_MS = 6000;
const MAX_REDIRECTS = 3;
const MAX_BYTES = 300_000;
/** Some companies send from a domain that has no website of its own. */
const WEBSITES: Record<string, string> = {
  "facebookmail.com": "facebook.com",
  "redditmail.com": "reddit.com",
  "amazonses.com": "aws.amazon.com",
};

export interface Logo {
  type: string;
  body: Buffer;
}

/** Judged by the bytes, not by what the site claims. SVG is left out: it can hold scripts. */
export function imageType(body: Buffer): string | null {
  const starts = (...bytes: number[]) => bytes.every((byte, i) => body[i] === byte);
  if (starts(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (starts(0, 0, 1, 0) && body.length > 22) return "image/x-icon";
  if (body.toString("latin1", 0, 4) === "RIFF" && body.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  return null;
}

interface Reply {
  location: string | null;
  body: Buffer | null;
}

function get(url: URL, address: string, signal: AbortSignal): Promise<Reply> {
  const family = address.includes(":") ? 6 : 4;
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        signal,
        agent: false,
        // Connects to the address that was checked, as in one-click.ts.
        lookup: (_host, options, done) =>
          options.all ? done(null, [{ address, family }]) : done(null, address, family),
        headers: { "User-Agent": "Mozilla/5.0 (compatible; logo)", Accept: "image/*" },
      },
      (response) => {
        const { statusCode = 0, headers } = response;
        if (statusCode !== 200) {
          response.destroy();
          return resolve({ location: statusCode >= 300 && statusCode < 400 ? (headers.location ?? null) : null, body: null });
        }
        const parts: Buffer[] = [];
        let size = 0;
        response.on("data", (part: Buffer) => {
          size += part.length;
          if (size > MAX_BYTES) response.destroy(new Error("too big"));
          else parts.push(part);
        });
        response.on("end", () => resolve({ location: null, body: Buffer.concat(parts) }));
        response.on("error", reject);
      },
    );
    req.on("error", reject);
    req.end();
  });
}

async function getImage(start: string): Promise<Logo | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = new URL(start);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
      const addresses = (await lookup(url.hostname.replace(/^\[|\]$/g, ""), { all: true })).map((a) => a.address);
      if (addresses.length === 0 || !addresses.every(isPublicAddress)) return null;
      const { location, body } = await get(url, addresses.find((a) => !a.includes(":")) ?? addresses[0], signal);
      if (location) {
        url = new URL(location, url);
        continue;
      }
      const type = body && imageType(body);
      return type ? { type, body } : null;
    }
  } catch {
    // No logo, then. The app shows initials.
  }
  return null;
}

const cache = new Map<string, Promise<Logo | null>>();

export function findLogo(domain: string): Promise<Logo | null> {
  // Only a plain registered domain, never an IP address or a local name.
  if (getDomain(domain, { allowPrivateDomains: false }) !== domain) return Promise.resolve(null);
  let logo = cache.get(domain);
  if (!logo) {
    const site = WEBSITES[domain] ?? domain;
    logo = (async () =>
      (await getImage(`https://${site}/apple-touch-icon.png`)) ??
      (await getImage(`https://${site}/favicon.ico`)) ??
      // LinkedIn, for one, only answers here.
      (await getImage(`https://www.${site}/favicon.ico`)))();
    if (cache.size > 2000) cache.clear();
    cache.set(domain, logo);
  }
  return logo;
}
