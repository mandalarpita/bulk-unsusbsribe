import { getDomain } from "tldts";

import type { EmailRecord } from "./gmail/scan";

/** Many separate people or newsletters share these, so each address stands alone. */
const SHARED_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "yahoo.com", "ymail.com", "icloud.com", "me.com", "mac.com", "aol.com", "proton.me",
  "protonmail.com", "gmx.com", "gmx.net", "zoho.com", "googlegroups.com", "groups.io",
  "substack.com", "beehiiv.com", "ghost.io", "buttondown.email", "convertkit-mail.com",
  "convertkit-mail2.com", "ccsend.com", "mailchimpapp.com", "mcsv.net", "sendgrid.net",
]);

export interface Sender {
  key: string;
  name: string;
  emails: EmailRecord[];
  unread: number;
  lastReceived: number | null;
}

/** One key per app or company, so shop@mail.example.com and hi@example.com match. */
const domains = new Map<string, string>();

export function senderKey(address: string): string {
  const host = address.slice(address.lastIndexOf("@") + 1);
  let domain = domains.get(host);
  if (domain === undefined) {
    domain = getDomain(host) ?? host;
    domains.set(host, domain);
  }
  return SHARED_DOMAINS.has(domain) ? address : domain;
}

function mostCommonName(emails: EmailRecord[]): string {
  const counts = new Map<string, number>();
  for (const { name } of emails) if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
  const best = [...counts].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
  return best?.[0] ?? "";
}

/** Fullest first. */
export function groupSenders(records: EmailRecord[]): Sender[] {
  const groups = new Map<string, EmailRecord[]>();
  for (const record of records) {
    const key = senderKey(record.address);
    const group = groups.get(key);
    if (group) group.push(record);
    else groups.set(key, [record]);
  }
  return [...groups]
    .map(([key, emails]) => ({
      key,
      name: mostCommonName(emails) || key,
      emails,
      unread: emails.filter((email) => email.unread).length,
      lastReceived: emails.reduce<number | null>(
        (latest, { date }) => (date !== null && (latest === null || date > latest) ? date : latest),
        null,
      ),
    }))
    .sort((a, b) => b.emails.length - a.emails.length || a.name.localeCompare(b.name));
}

export function initials(name: string): string {
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? ["?"];
  const letters =
    words.length > 1
      ? words.slice(0, 2).map((word) => [...word][0]).join("")
      : words[0].slice(0, 2);
  return letters.toUpperCase();
}
