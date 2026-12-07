// Makes the README's five pictures in docs/screenshots/ from a demo world at 1440 x 900: npm run screenshots.
import { test } from "@playwright/test";
import { openWorld } from "./world";

test("README screenshots", async ({ page }) => {
  await openWorld(page);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: "docs/screenshots/world.png" });
  for (const tab of ["tasks", "journal", "puzzles", "stats"]) {
    await page.goto(`/${tab}`);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `docs/screenshots/${tab}.png` });
  }
});
