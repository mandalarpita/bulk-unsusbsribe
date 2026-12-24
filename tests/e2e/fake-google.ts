import type { Page } from "@playwright/test";

// Stands in for Google in tests only. No test contacts Google.
// The app's own sign-in routes are tested in src/lib/server/google.test.ts.
const BRANDS = [
  "Northwind Shop", "Daily Paper", "Fern Studio", "Loom Travel", "Pixel Games", "Bright Bank",
  "Harbor Books", "Kite Social", "Moss Garden", "Orbit Tools", "Plum Kitchen", "Quill Notes",
  "Ridge Outdoor", "Sable Coffee", "Tide Music", "Umber Art",
];

const BY_WEB = new Set(["Moss Garden"]);
const BY_EMAIL = new Set(["Loom Travel"]);

/** Busier brands come first, like a real inbox. */
const brandOf = (i: number) => BRANDS[Math.floor(((i * 0.618) % 1) ** 2 * BRANDS.length)];

export interface Fake {
  connected: boolean;
  /** Ids of every email whose details were read. */
  read: string[];
  /** How many emails are in Promotions, newest first. */
  received: number;
  /** Northwind also writes from an address it never used before. */
  newAddress: boolean;
}

export async function fakeGoogle(page: Page, received = 24, sent = 6): Promise<Fake> {
  const fake: Fake = { connected: false, read: [], received, newAddress: false };
  await page.route("**/api/google/connect", (route) => {
    fake.connected = true;
    return route.fulfill({ contentType: "text/html", body: "<script>location.replace('/')</script>" });
  });
  await page.route("**/api/google/token", (route) =>
    fake.connected
      ? route.fulfill({ json: { token: "fake-token", expiresInMs: 3_599_000, name: "Sam Lee", picture: null } })
      : route.fulfill({ status: 204 }),
  );
  await page.route("**/api/google/disconnect", (route) => {
    fake.connected = false;
    return route.fulfill({ json: { removed: true } });
  });
  await page.route("**/api/logo?*", (route) => route.fulfill({ status: 404 }));
  await page.route("https://gmail.googleapis.com/**", (route) => {
    const url = new URL(route.request().url());
    const label = url.searchParams.get("labelIds");
    const id = url.pathname.match(/messages\/(\w+)/)?.[1];
    const ids = (count: number, prefix: string) => ({
      messages: Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i}` })),
    });

    let json: object = {};
    if (url.pathname.endsWith("/profile")) {
      json = { emailAddress: "me@example.com", messagesTotal: 1200 };
    } else if (label === "CATEGORY_PROMOTIONS") {
      const { messages } = ids(fake.received, "r");
      json = { messages: fake.newAddress ? [{ id: "n0" }, ...messages] : messages };
    }
    else if (label === "SENT") json = ids(sent, "s");
    else if (id?.startsWith("s")) {
      json = { id, payload: { headers: [{ name: "To", value: "pal@example.org" }] } };
    } else if (id) {
      fake.read.push(id);
      const n = Number(id.slice(1));
      const brand = brandOf(n);
      const domain = `${brand.toLowerCase().replace(" ", "-")}.com`;
      json = {
        id,
        labelIds: [["CATEGORY_PROMOTIONS", "CATEGORY_UPDATES", "CATEGORY_SOCIAL", "CATEGORY_FORUMS"][n % 11 % 4], ...(brand === BRANDS[0] || n % 3 ? ["UNREAD"] : [])],
        payload: {
          headers: [
            { name: "From", value: `${brand} <${id[0] === "n" ? "news" : n % 2 ? "deals" : "hello"}@${domain}>` },
            { name: "Subject", value: `Update ${n} from ${brand}` },
            {
              name: "List-Unsubscribe",
              value: BY_EMAIL.has(brand) ? `<mailto:leave@${domain}>` : `<https://${domain}/leave>`,
            },
            ...(BY_WEB.has(brand)
              ? []
              : [{ name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" }]),
            { name: "Date", value: new Date(Date.UTC(2026, 10, 30) - n * 36e5 + (id[0] === "n" ? 9 * 864e5 : 0)).toUTCString() },
          ],
        },
      };
    }
    return route.fulfill({
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
      json,
    });
  });
  return fake;
}

export async function connect(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: "Sign in with Google" }).click();
  await page.getByRole("button", { name: "Start checking my mailbox" }).waitFor();
}

export async function disconnect(page: Page) {
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: /^Account/ }).click();
  await page.getByRole("menuitem", { name: "Disconnect" }).click();
}
