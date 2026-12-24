export type UnsubscribeMethod =
  | { kind: "one-click"; url: string }
  | { kind: "web"; url: string }
  | { kind: "email"; url: string }
  | { kind: "none" };

export const METHOD_LABELS: Record<UnsubscribeMethod["kind"], string> = {
  "one-click": "One click",
  web: "On their website",
  email: "By email",
  none: "No working link",
};

/** Opens a filled-in Gmail message. The user still has to press Send. */
export function composeLink(mailto: string): string {
  const url = new URL(mailto);
  const field = (name: string) =>
    [...url.searchParams].find(([key]) => key.toLowerCase() === name)?.[1] ?? "";
  const params = new URLSearchParams({
    view: "cm",
    fs: "1",
    to: decodeURIComponent(url.pathname),
    su: field("subject") || "Unsubscribe",
    body: field("body") || "Please unsubscribe me from this list.",
  });
  return `https://mail.google.com/mail/?${params}`;
}

function parseUrl(value: string): URL | null {
  try {
    return new URL(value.replace(/\s+/g, ""));
  } catch {
    return null;
  }
}

/** One click (RFC 8058) needs an https link and the matching Post header. */
export function parseUnsubscribe(header: string, postHeader: string | null): UnsubscribeMethod {
  const parts = [...header.matchAll(/<([^>]+)>/g)].map((match) => match[1]);
  const urls = (parts.length ? parts : header.split(",")).map(parseUrl).filter((url) => url !== null);

  const https = urls.find((url) => url.protocol === "https:");
  if (https && /^\s*List-Unsubscribe\s*=\s*One-Click\s*$/i.test(postHeader ?? "")) {
    return { kind: "one-click", url: https.href };
  }
  const web = https ?? urls.find((url) => url.protocol === "http:");
  if (web) return { kind: "web", url: web.href };
  const email = urls.find((url) => url.protocol === "mailto:" && url.pathname.includes("@"));
  return email ? { kind: "email", url: email.href } : { kind: "none" };
}
