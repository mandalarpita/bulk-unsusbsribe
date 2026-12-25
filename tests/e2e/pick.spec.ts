import { readFile } from "node:fs/promises";

import { expect, test, type Page, type Locator } from "@playwright/test";

import { expectAccessible } from "./accessible";
import { connect, disconnect, fakeGoogle } from "./fake-google";

const select = (page: Page, name: string) => page.getByRole("checkbox", { name: `Select ${name}`, exact: true });
const search = (page: Page) => page.getByRole("searchbox", { name: "Search senders" });

test.beforeEach(async ({ page }) => {
  await fakeGoogle(page);
  await connect(page);
  await page.getByRole("button", { name: "Start checking my mailbox" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Your pile of mail" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Choose senders" }).click();
});

test("filter by group, select all, and see details", async ({ page }) => {
  const review = page.getByRole("button", { name: "Review" });
  await expect(page.getByText("Nothing selected")).toBeAttached();
  await expect(review).toHaveCount(0);

  // The busiest sender is first, as it was while scanning.
  await expect(page.getByRole("list").getByRole("checkbox").first()).toHaveAccessibleName("Select Northwind Shop");

  // Tab names, the title and "Select all" start on the same line.
  const left = (locator: Locator) => locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return Math.round(range.getBoundingClientRect().left);
  });
  const edge = (await page.getByRole("heading", { level: 1 }).boundingBox())!.x;
  expect(await left(page.getByRole("button", { name: /^All senders/ }))).toBe(edge);
  expect(Math.round((await page.getByRole("checkbox", { name: /^Select all/ }).boundingBox())!.x)).toBe(edge);

  await page.getByRole("button", { name: /^Worth keeping/ }).click();
  await expect(select(page, "Bright Bank")).toBeVisible();
  // In their own tab they can all be picked. Review still asks about each one.
  await page.getByRole("checkbox", { name: /^Select all/ }).check();
  await expect(select(page, "Bright Bank")).toBeChecked();
  await review.click();
  await expect(page.getByText("Are you sure? Looks like a bank or money service.")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("button", { name: /^All senders/ }).click();

  // Select all never touches the bank.
  await page.getByRole("checkbox", { name: /^Select all/ }).check();
  await expect(select(page, "Northwind Shop")).toBeChecked();
  await expect(select(page, "Bright Bank")).not.toBeChecked();
  await page.getByRole("button", { name: "Clear" }).click();
  await expect(page.getByText("Nothing selected")).toBeAttached();

  // A click anywhere on the card selects it.
  await page.getByRole("listitem").filter({ hasText: "Northwind Shop" }).getByText(/^\d+% unread$/).click();
  await expect(select(page, "Northwind Shop")).toBeChecked();

  // One brand, two mailing lists: leave only one of them.
  await page.getByRole("button", { name: "Details for Northwind Shop" }).click();
  const panel = page.getByRole("complementary", { name: "Sender details" });
  await expect(panel.getByRole("heading", { level: 2 })).toBeFocused();
  await expect(panel.getByText(/^Update \d+ from Northwind Shop/).first()).toBeVisible();
  await expect(panel.getByRole("link", { name: /See in Gmail/ })).toHaveAttribute("href", /#search\/from%3A\(northwind-shop\.com\)$/);
  await panel.getByRole("checkbox", { name: "Select deals@northwind-shop.com" }).uncheck();
  await expect(select(page, "Northwind Shop")).toHaveJSProperty("indeterminate", true);
  await expectAccessible(page);
  await page.keyboard.press("Escape");

  await search(page).fill("moss");
  await expect(page.getByRole("list").first().getByRole("checkbox")).toHaveCount(1);
  await search(page).fill("zzz");
  await expect(page.getByText("Nothing matches")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Clear filters" }).click();

  await review.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Unsubscribe from 1 sender?");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByText(/^1 selected/)).toBeVisible();
});

test("throw senders where they belong", async ({ page }) => {
  await page.getByRole("button", { name: "Pile", exact: true }).click();
  const piece = (name: string) => page.getByRole("button", { name: new RegExp(`^${name}, \\d+ email`) });
  const settled = async (name: string) => {
    // Still for a while: on a busy computer, one that's about to fall can look still.
    let last = "";
    let still = 0;
    await expect
      .poll(async () => {
        const now = JSON.stringify(await piece(name).boundingBox());
        still = now === last ? still + 1 : 0;
        last = now;
        return still >= 3;
      }, { intervals: [250], timeout: 15_000 })
      .toBe(true);
  };
  const carry = async (name: string, zone: "leave" | "keep") => {
    // On a phone, the bars at the top and bottom would cover part of the pile.
    await page.locator("[data-zone=keep]").evaluate((element) => {
      const area = element.closest(".scroll-area")!;
      const inside = getComputedStyle(area).overflowY === "auto";
      const edge = inside ? area.getBoundingClientRect().top : 80;
      (inside ? area : document.documentElement).scrollBy(0, element.getBoundingClientRect().top - edge);
    });
    await settled(name);
    const from = (await piece(name).boundingBox())!;
    const to = (await page.locator(`[data-zone=${zone}]`).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
    await expect(page.locator("[data-over]")).toHaveAttribute("data-zone", zone);
    await page.mouse.up();
  };

  await carry("Northwind Shop", "leave");
  await expect(page.getByText(/^1 selected/)).toBeVisible();
  await expect(piece("Northwind Shop")).toHaveCount(0);

  await carry("Harbor Books", "keep");
  await expect(piece("Harbor Books")).toHaveCount(0);
  const takeOut = page.getByRole("button", { name: "Take Harbor Books out of Keep" });
  await takeOut.click(); // and back onto the pile
  await expect(piece("Harbor Books")).toBeVisible();
  await carry("Harbor Books", "keep");
  await expect(takeOut).toBeVisible();
  await expect(page.getByText(/^1 selected/)).toBeVisible();

  // A click opens it, and it can be done from there by keyboard.
  await piece("Daily Paper").focus();
  await page.keyboard.press("Enter");
  const panel = page.getByRole("complementary", { name: "Sender details" });
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText("Daily Paper");
  await panel.getByRole("button", { name: "Leave" }).click();
  await expect(page.getByText(/^2 selected/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await settled("Bright Bank");
  await expectAccessible(page);

  await page.getByRole("button", { name: "Stamps", exact: true }).click();
  await expect(select(page, "Northwind Shop")).toBeChecked();
  await expect(page.getByRole("listitem").filter({ hasText: "Harbor Books" }).getByText("Keeping")).toBeVisible();
});

test("every screen has an address, and Back and Forward work", async ({ page }) => {
  await page.route("**/api/unsubscribe", (route) => route.fulfill({ json: { status: "sent" } }));
  const title = page.getByRole("heading", { level: 1 });
  const list = /^\d+ senders?, /;
  await expect(page).toHaveURL("/");
  await select(page, "Northwind Shop").check();

  await page.getByRole("link", { name: "Scan" }).click();
  await expect(page).toHaveURL("/scan");
  await page.getByRole("link", { name: "Unsubscribed" }).click();
  await expect(page).toHaveURL("/unsubscribed");
  await expect(page).toHaveTitle(/^Unsubscribed/);
  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(title).toHaveText("Privacy notice");

  await page.goBack();
  await expect(title).toHaveText("Unsubscribed");
  await page.goBack();
  await expect(title).toHaveText("Your pile of mail");
  await page.goBack();
  await expect(title).toHaveText(list);
  await expect(select(page, "Northwind Shop")).toBeChecked();
  await page.goForward();
  await expect(title).toHaveText("Your pile of mail");
  await page.reload();
  await expect(title).toHaveText("Your pile of mail");
  await page.goBack();

  // The list comes back as it was left: same filter, same place on the page.
  await search(page).fill("o");
  const place = () =>
    page.evaluate(() => Math.max(window.scrollY, document.querySelector(".scroll-area")?.scrollTop ?? 0));
  await page.evaluate(() => {
    window.scrollTo(0, 150);
    document.querySelector(".scroll-area")!.scrollTo(0, 150);
  });
  await page.getByRole("button", { name: "Review" }).click();
  await expect(page).toHaveURL("/review");
  await expect.poll(place).toBe(0);
  await page.goBack();
  await expect(search(page)).toHaveValue("o");
  await expect.poll(place).toBe(150);

  // Once sent, Back skips the finished review.
  await page.goForward();
  await page.getByRole("button", { name: "Unsubscribe", exact: true }).click();
  await expect(page).toHaveURL("/sent");
  await expect(title).toHaveText("All done");
  await page.goBack();
  await expect(title).toHaveText(list);
});

test("go one at a time with the keyboard, and undo", async ({ page }) => {
  await page.getByRole("button", { name: "One at a time" }).click();
  const name = page.getByRole("heading", { level: 2 });
  await expect(name).toHaveText("Northwind Shop");
  await expectAccessible(page);

  await page.keyboard.press("l");
  await expect(page.getByText("1 selected")).toBeVisible();
  await expect(name).not.toHaveText("Northwind Shop");
  await page.keyboard.press("k");
  await page.keyboard.press("u");
  await page.keyboard.press("u");
  await expect(name).toHaveText("Northwind Shop");
  await expect(page.getByText("0 selected")).toBeVisible();

  // Dragging the envelope works too: a small pull springs back, a big one counts.
  const card = (await name.boundingBox())!;
  const drag = async (by: number) => {
    await page.mouse.move(card.x + 5, card.y + 5);
    await page.mouse.down();
    await page.mouse.move(card.x + 5 + by, card.y + 8, { steps: 6 });
    await page.mouse.up();
  };
  await drag(40);
  await expect(name).toHaveText("Northwind Shop");
  await drag(170);
  await expect(name).not.toHaveText("Northwind Shop");
  await expect(page.getByText("0 selected")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Nothing selected")).toBeAttached();
  await expect(page.getByRole("listitem").filter({ hasText: "Northwind Shop" }).getByText("Keeping")).toBeVisible();
});

test("confirm, see each result, retry, and remember who was left", async ({ page }) => {
  const sent: { url: string; headers: Record<string, string> }[] = [];
  let harborTries = 0;
  await page.route("**/api/unsubscribe", async (route) => {
    const request = route.request();
    const { url } = request.postDataJSON();
    sent.push({ url, headers: await request.allHeaders() });
    const fail = url.includes("harbor") && harborTries++ === 0;
    await route.fulfill({ json: fail ? { status: "failed", reason: "timeout" } : { status: "sent" } });
  });

  for (const name of ["Northwind Shop", "Harbor Books", "Moss Garden", "Loom Travel"]) {
    await search(page).fill(name);
    await select(page, name).check();
  }
  await page.getByRole("button", { name: "Review" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Unsubscribe from 4 senders?");
  await expectAccessible(page);
  expect(sent).toEqual([]); // nothing leaves before confirming

  await page.getByRole("button", { name: "Unsubscribe", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Almost done");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.getByText("They took too long to answer.").first()).toBeVisible();
  await expectAccessible(page);
  for (const { headers } of sent) expect(JSON.stringify(headers)).not.toContain("fake-token");

  await expect(page.getByRole("link", { name: /Open their page for Moss Garden/ }).first()).toHaveAttribute(
    "href",
    "https://moss-garden.com/leave",
  );
  await expect(page.getByRole("link", { name: /Write the email for Loom Travel/ }).first()).toHaveAttribute(
    "href",
    /^https:\/\/mail\.google\.com\/mail\/\?view=cm.*leave%40loom-travel\.com/,
  );
  await page.getByRole("button", { name: "Retry Harbor Books" }).first().click();
  await expect(page.getByRole("heading", { name: /^Failed/ })).toHaveCount(0);

  const saved = await page.evaluate(() => JSON.stringify(localStorage));
  expect(Object.keys(JSON.parse(saved))).toEqual(["bulk-unsubscribe-totals"]);
  expect(saved).not.toMatch(/northwind|harbor|moss|loom|example|https?:/i);

  await page.getByRole("button", { name: "Back" }).click();
  await expect(select(page, "Northwind Shop")).toHaveCount(0);

  await page.reload();
  await page.getByRole("link", { name: "Unsubscribed" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Unsubscribed" })).toBeFocused();
  await expect(page.getByRole("heading", { name: /^Waiting/ })).toBeVisible();
  await expect(page.getByText(/^We'll know/).first()).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Northwind Shop" }).first()).toBeVisible();
  await expectAccessible(page);

  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download my data" }).click(),
  ]);
  expect(file.suggestedFilename()).toBe("bulk-unsubscribe-data.csv");
  expect(await readFile(await file.path(), "utf8")).toMatch(/Northwind Shop,deals@northwind-shop\.com,.*,Waiting,/);
  await page.getByRole("button", { name: /^Account/ }).click();
  await expect(page.getByRole("menuitem", { name: "Download my data" })).toBeVisible();
  await expectAccessible(page, ["region"]); // An open menu sits outside the page's sections.
  await page.keyboard.press("Escape");
  await disconnect(page);
  await expect(page.getByText("Disconnected")).toBeVisible();
});

/** Pretends every request was made on this day, to a sender who writes daily. */
const askedOn = (page: Page, at: number) =>
  page.evaluate(
    (at) =>
      new Promise<void>((resolve) => {
        const opening = indexedDB.open("bulk-unsubscribe");
        opening.onsuccess = () => {
          const change = opening.result.transaction("requests", "readwrite");
          const store = change.objectStore("requests");
          store.openCursor().onsuccess = (event) => {
            const cursor = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
            if (!cursor) return;
            cursor.update({ ...cursor.value, at, list: { ...cursor.value.list, perMonth: 30 } });
            cursor.continue();
          };
          change.oncomplete = () => {
            opening.result.close();
            resolve();
          };
        };
      }),
    at,
  );

test("follow each request until they stop", async ({ page }) => {
  await page.route("**/api/unsubscribe", (route) => route.fulfill({ json: { status: "sent" } }));
  for (const name of ["Northwind Shop", "Moss Garden"]) {
    await search(page).fill(name);
    await select(page, name).check();
  }
  await page.getByRole("button", { name: "Review" }).click();
  await page.getByRole("button", { name: "Unsubscribe", exact: true }).click();
  await page.getByRole("link", { name: "Unsubscribed" }).click();

  // Finishing it by hand is followed like the rest.
  const tile = (name: string) => page.getByLabel("Your results").getByText(name, { exact: true }).locator("..");
  const waiting = Number.parseInt((await tile("Waiting").getByRole("definition").innerText()));
  for (const done = page.getByRole("button", { name: /I.ve done it Moss Garden/ }); await done.count(); ) await done.first().click();
  await expect(page.getByRole("heading", { name: /^Needs you/ })).toHaveCount(0);
  await expect(tile("Waiting").getByRole("definition")).not.toHaveText(String(waiting));
  await expect(tile("Stopped").getByRole("definition")).toHaveText("0");

  // Asked before their latest emails: they carried on.
  await askedOn(page, Date.UTC(2026, 10, 20));
  await page.reload();
  await expect(page.getByRole("heading", { name: /^Still emailing/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask again Northwind Shop" }).first()).toBeVisible();
  await expectAccessible(page);

  // Asked after them, and nothing since: they stopped.
  await askedOn(page, Date.UTC(2026, 11, 1));
  await page.reload();
  const northwind = page.getByRole("listitem").filter({ hasText: "Northwind Shop" }).first();
  await expect(page.getByRole("heading", { name: /^Stopped/ })).toBeVisible();
  await expect(northwind.getByText(/^No emails since/)).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Still emailing/ })).toHaveCount(0);
});

test("flags the same company on a new address", async ({ page }) => {
  await page.route("**/api/unsubscribe", (route) => route.fulfill({ json: { status: "sent" } }));
  await select(page, "Northwind Shop").check();
  await page.getByRole("button", { name: "Review" }).click();
  await page.getByRole("button", { name: "Unsubscribe", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("All done");
  await askedOn(page, Date.UTC(2026, 11, 1));
  await page.unrouteAll();
  const fake = await fakeGoogle(page);
  fake.connected = true;
  fake.newAddress = true;
  await page.route("**/api/unsubscribe", (route) => route.fulfill({ json: { status: "sent" } }));
  await page.reload();
  await expect(page).toHaveURL("/sent"); // a reload stays on the same screen
  await page.getByRole("link", { name: "Subscriptions" }).click();
  await page.getByRole("button", { name: "Check for new emails" }).click();
  await expect(page.getByText("25 of 25 emails checked")).toBeVisible();

  await page.getByRole("link", { name: "Unsubscribed" }).click();
  await expect(page.getByText("Northwind Shop is emailing you from another address")).toHaveCount(1);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Leave this too news@northwind-shop.com" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Unsubscribe from 1 sender?");
  await page.getByRole("button", { name: "Unsubscribe", exact: true }).click();
  await page.getByRole("link", { name: "Unsubscribed" }).click();
  await expect(page.getByText(/from another address/)).toHaveCount(0);
});

test("only the content scrolls when there is room", async ({ page, viewport }) => {
  test.skip(viewport!.width < 1024, "the whole page scrolls on a phone");
  const title = page.getByRole("heading", { level: 1 });
  const area = page.locator(".scroll-area");
  const scrolled = () => area.evaluate((element) => element.scrollTop);
  const pageFits = async () => {
    const extra = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    expect(extra).toBe(0);
    await expect(title).toBeInViewport();
  };

  // Over the cards, over the title, and with the keyboard.
  await page.getByRole("button", { name: "Details for Northwind Shop" }).hover();
  const start = await scrolled();
  await page.mouse.wheel(0, 60);
  await expect.poll(scrolled).toBe(start + 60);
  await title.hover();
  await page.mouse.wheel(0, 20);
  await expect.poll(scrolled).toBe(start + 80);
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press("Home");
  await expect.poll(scrolled).toBe(0);
  await page.keyboard.press("PageDown");
  await expect.poll(scrolled).toBeGreaterThan(100);
  await pageFits();
  // Another group starts from its first card.
  await page.getByRole("button", { name: /^Suggested to leave/ }).click();
  await expect.poll(scrolled).toBe(0);

  await page.getByRole("link", { name: "Scan" }).click();
  await expect(title).toHaveText("Your pile of mail");
  await pageFits();

  await page.getByRole("link", { name: "Privacy" }).click();
  await expect(title).toHaveText("Privacy notice");
  const contents = page.getByRole("navigation", { name: "On this page" });
  const at = await contents.boundingBox();
  for (const name of ["Cookies", "Common questions", "Contact"]) {
    await contents.getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { level: 2, name: name === "Cookies" ? /cookies/ : name === "Contact" ? /contact us/ : name })).toBeInViewport();
    await expect(contents.getByRole("link", { name })).toHaveAttribute("aria-current", "location");
  }
  await expect.poll(scrolled).toBeGreaterThan(1000);
  expect(await contents.boundingBox()).toEqual(at);
  await pageFits();
});
