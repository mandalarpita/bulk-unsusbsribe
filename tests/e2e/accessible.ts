import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** No accessibility problems, and nothing wider than the screen. */
export async function expectAccessible(page: Page, skip: string[] = []) {
  // Text that is still fading in would look too faint. Endless spinners are skipped.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.effect?.getComputedTiming().endTime === Infinity),
  );
  await expect(page).toHaveTitle(/./); // The title is blank for a moment between pages.
  expect((await new AxeBuilder({ page }).disableRules(skip).analyze()).violations).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}
