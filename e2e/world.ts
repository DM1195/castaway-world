import { expect, type Page } from "@playwright/test";

export type Walk = { getState: () => { actions: { you: () => [number, number] | null; walkUp: (to: [number, number]) => void; placeAt: (at: [number, number]) => void } | null } };

// Opens the World and clears what stands over it at first: a cutscene's Skip, the day card's Look around.
export async function openWorld(page: Page) {
  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { __walk?: Walk }).__walk?.getState().actions?.you() != null, null, { timeout: 60_000 });
  const skip = page.getByRole("button", { name: "Skip" });
  const look = page.getByRole("button", { name: "Look around" });
  for (let i = 0; i < 16; i++) {
    if (await skip.isVisible()) await skip.click();
    else if (await look.isVisible()) await look.click();
    else if (i > 6) break;
    await page.waitForTimeout(500);
  }
}
