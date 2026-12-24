import { expect, test } from "@playwright/test";

import { expectAccessible } from "./accessible";
import { connect, disconnect, fakeGoogle } from "./fake-google";

const heading = "heading";
/** The title of the list says what was found. */
const LIST = /^\d+ senders?, \d+ emails?$/;

test("connect, scan and disconnect by keyboard, leaving nothing behind", async ({ page, context }) => {
  const errors: string[] = [];
  const hosts = new Set<string>();
  page.on("console", (message) => {
    // A sender without a logo is a normal 404.
    if (message.type() === "error" && !message.location().url.includes("/api/logo")) errors.push(message.text());
  });
  page.on("request", (request) => hosts.add(new URL(request.url()).host));

  await fakeGoogle(page);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sign in with Google" })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Sign in with Google" }).focus();
  await page.keyboard.press("Enter");

  const start = page.getByRole("button", { name: "Start checking my mailbox" });
  await expect(start).toBeVisible();
  await expectAccessible(page);
  await start.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole(heading, { level: 1, name: "Checking your mailbox" })).toBeFocused();
  await expect(page).toHaveURL("/scan");
  await expectAccessible(page);
  await expect(page.getByRole(heading, { level: 1, name: "Your pile of mail" })).toBeVisible({ timeout: 20_000 });
  await expectAccessible(page);
  await page.getByRole("button", { name: "Choose senders" }).click();
  await expect(page.getByRole(heading, { level: 1, name: LIST })).toBeFocused();
  // The pile can always be opened again.
  await page.getByRole("link", { name: "Scan" }).click();
  await expect(page.getByRole(heading, { level: 1, name: "Your pile of mail" })).toBeFocused();
  await expect(page.getByRole(heading, { name: "Top senders" })).toBeVisible();
  await page.getByRole("link", { name: "Subscriptions" }).click();
  await expect(page.getByText("24 of 24 emails checked")).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(page.getByRole(heading, { level: 1, name: "Privacy" })).toBeVisible();
  await page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "FAQ" }).click();
  await expect(page).toHaveURL("/privacy#faq");
  await expect(page.getByRole(heading, { name: "FAQ" })).toBeInViewport();
  await expect(page.getByText("Its permission can’t open the text or attachments.")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: "Subscriptions" }).click();
  await expect(page.getByText("24 of 24 emails checked")).toBeVisible();

  await disconnect(page);
  await expect(page.getByText("Google removed this app's access")).toBeVisible();
  await expectAccessible(page);
  await expect(page.getByText("Northwind Shop")).toHaveCount(0);

  const saved = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("bulk-unsubscribe");
      request.onsuccess = () => resolve(request.result);
    });
    const names = [...db.objectStoreNames];
    const counts = await Promise.all(
      names.map(
        (name) =>
          new Promise<number>((resolve) => {
            const request = db.transaction(name).objectStore(name).count();
            request.onsuccess = () => resolve(request.result);
          }),
      ),
    );
    return { stores: names.length, items: counts.reduce((a, b) => a + b), local: localStorage.length };
  });
  expect(saved).toEqual({ stores: 4, items: 0, local: 0 });
  expect(await context.cookies()).toEqual([]);
  expect([...hosts].sort()).toEqual(["gmail.googleapis.com", "localhost:3100"]);
  expect(errors).toEqual([]);
});

test("a reload keeps the connection and the results", async ({ page }) => {
  const fake = await fakeGoogle(page);
  await connect(page);
  await page.getByRole("button", { name: "Start checking my mailbox" }).click();
  await expect(page.getByText("24 of 24 emails checked")).toBeVisible({ timeout: 20_000 });
  const read = fake.read.length;

  await page.reload();
  await expect(page.getByText("24 of 24 emails checked")).toBeVisible();
  await expect(page.getByRole(heading, { level: 1, name: "Your pile of mail" })).toBeVisible(); // the same page
  expect(fake.read.length).toBe(read);

  // Choices last too.
  await page.getByRole("button", { name: "Choose senders" }).click();
  await page.getByRole("checkbox", { name: "Select Northwind Shop" }).check();
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Select Northwind Shop" })).toBeChecked();

  // Only what arrived since then is read.
  await page.getByRole("button", { name: "Check for new emails" }).click();
  fake.received = 26;
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /^Check/ }).first().click();
  await expect(page.getByText("26 of 26 emails checked")).toBeVisible();
  expect(new Set(fake.read).size).toBe(fake.read.length);
});

test("a scan carries on after a reload, and nothing is read twice", async ({ page }) => {
  const fake = await fakeGoogle(page, 60, 0);
  await connect(page);
  await page.getByRole("button", { name: "Start checking my mailbox" }).click();
  await expect.poll(() => fake.read.length).toBeGreaterThan(20);
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.getByText("60 of 60 emails checked")).toBeVisible({ timeout: 25_000 });
  // A few may have been on their way when the page closed.
  expect(fake.read.length).toBeLessThan(75);
  expect(new Set(fake.read).size).toBe(60);
});

test("the next run counts on from the last one", async ({ page }) => {
  const fake = await fakeGoogle(page, 40, 0);
  await connect(page);
  await page.getByRole("button", { name: "Start checking my mailbox" }).click();
  await expect(page.getByText("40 of 40 emails checked")).toBeVisible({ timeout: 25_000 });

  fake.received = 70;
  const low: number[] = [];
  await page.getByRole("button", { name: "Check for new emails" }).click();
  const main = page.getByText(/\d of \d+ emails checked/);
  while (!(await main.innerText()).includes("70 of 70") && low.length < 100) {
    low.push(Number.parseInt(await main.innerText()));
    await page.waitForTimeout(100);
  }
  await expect(page.getByText("70 of 70 emails checked")).toBeVisible();
  expect(Math.min(...low)).toBeGreaterThanOrEqual(40);
  expect(low).toEqual([...low].sort((a, b) => a - b)); // it never goes back
});

test("a run cut short by Gmail keeps its place", async ({ page }) => {
  await fakeGoogle(page, 60, 0);
  await connect(page);
  await page.getByRole("button", { name: "Start checking my mailbox" }).click();
  await expect(page.getByText(/in this run/)).toBeVisible();
  await page.waitForTimeout(3000);
  let refuse = true;
  await page.route("https://gmail.googleapis.com/**", (route) => 
    refuse ? route.fulfill({ status: 403, body: "dailyLimitExceeded" }) : route.fallback(),
  );
  await expect(page.getByText(/reached today's Gmail limit/)).toBeVisible();
  refuse = false;
  await page.getByRole("button", { name: /^Continue/ }).click();
  await expect(page.getByText(/^(?!0 )\d+ of 60 in this run/)).toBeVisible();
});

test("clearing cookies clears the results too", async ({ page }) => {
  const fake = await fakeGoogle(page);
  await connect(page);
  await page.getByRole("button", { name: "Start checking my mailbox" }).click();
  await expect(page.getByText("24 of 24 emails checked")).toBeVisible({ timeout: 20_000 });
  fake.connected = false;
  await page.reload();
  await page.getByRole("link", { name: "Sign in with Google" }).click();
  await expect(page.getByRole("button", { name: "Start checking my mailbox" })).toBeVisible();
});

test("choose while the scan runs, and nothing moves until asked", async ({ page }) => {
  await fakeGoogle(page, 900, 0);
  await connect(page);
  await page.getByRole("button", { name: "Start checking my mailbox" }).click();
  await expect(page.getByRole(heading, { name: "Top senders so far" })).toBeVisible();
  await page.getByRole("button", { name: "Choose senders" }).click();
  await expect(page.getByRole(heading, { level: 1, name: LIST })).toBeFocused();

  const names = () => page.getByRole("list").getByRole("checkbox").evaluateAll((all) => all.map((box) => box.ariaLabel));
  const before = await names();
  const show = page.getByRole("button", { name: /^Show \d+ new$/ });
  await expect(show).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await names()).toEqual(before);

  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText(/Stopped/)).toBeVisible();
  await expectAccessible(page); // also with the pointer over the button
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: "Stop" }).click();
  await page.waitForTimeout(1200);
  const runCount = async () => Number((await page.getByText(/in this run/).innerText()).match(/(\d+) of 900/)![1]);
  const stoppedAt = await runCount();
  await page.reload(); // a stopped scan stays stopped, and keeps its place
  await page.getByRole("button", { name: /^Continue/ }).click();
  await expect(page.getByText(/ of 900 in this run/)).toBeVisible();
  expect(await runCount()).toBeGreaterThanOrEqual(stoppedAt);
});

test("keeps its pace in a background tab", async ({ page }) => {
  await fakeGoogle(page);
  await page.goto("/");
  const [reply, status] = await page.evaluate(async () => {
    const worker = new Worker("/timer-worker.js");
    const done = new Promise((resolve, reject) => {
      worker.onmessage = (event) => resolve(event.data);
      worker.onerror = () => reject(new Error("blocked"));
    });
    worker.postMessage({ id: 7, ms: 10 });
    return [await done, (await fetch("/timer-worker.js")).status];
  });
  expect([reply, status]).toEqual([7, 200]);
});

test("explains a problem from Google's page", async ({ page }) => {
  await fakeGoogle(page);
  await page.goto("/?problem=access-denied");
  await expect(page.getByText("You didn't give access")).toBeVisible();
  await expect(page).toHaveURL("/");
  await expectAccessible(page);
});

test("shows setup steps when there are no keys", async ({ page }) => {
  await page.goto("http://localhost:3101");
  await expect(page.getByRole(heading, { level: 1 })).toHaveText("Set up your Google key");
  await expect(page.getByText("http://localhost:3101/api/google/callback")).toBeVisible();
  await expectAccessible(page);

  const file = (text: string) => ({ name: "key.json", mimeType: "application/json", buffer: Buffer.from(text) });
  const chooser = page.getByLabel("Choose the file you downloaded from Google");
  await chooser.setInputFiles(file("{}"));
  await expect(page.getByText("That file isn’t a Google key.")).toBeVisible();
  await page.getByLabel("Client ID").fill("abc");
  await page.getByLabel("Client secret").fill("abc");
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page.getByText("That doesn’t look like a client ID.")).toBeVisible();
  await expectAccessible(page);

  // Not really saved: this server is shared with the other tests.
  let sent: unknown;
  await page.route("**/api/setup", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });
  const key = { client_id: "123-abc.apps.googleusercontent.com", client_secret: "GOCSPX-test-secret" };
  await chooser.setInputFiles(file(JSON.stringify({ web: key })));
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect.poll(() => sent).toEqual({ id: key.client_id, secret: key.client_secret });
});

test("refuses other host names", async ({ request }) => {
  const response = await request.get("/", { headers: { host: "evil.example" } });
  expect(response.status()).toBe(403);
});
