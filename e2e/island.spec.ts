import { expect, test } from "@playwright/test";
import { DOORS } from "../engine/island";
import { openWorld, type Walk } from "./world";

// Run in order on one demo world (Day 23). window.__walk is the island's store, set in demo mode only.
test.describe.configure({ mode: "serial" });

test("Tasks opens without the island", async ({ page }) => {
  await page.goto("/tasks");
  await expect(page.getByRole("button", { name: "Done" }).first()).toBeVisible();
  await page.waitForTimeout(3000);
  await expect(page.locator("canvas")).toHaveCount(0);
  expect(await page.evaluate(() => (window as unknown as { __walk: Walk }).__walk.getState().actions)).toBeNull();
});

test("the World opens", async ({ page }, info) => {
  await openWorld(page);
  if (info.project.name === "phone") await expect(page.locator(".dock-popup")).toBeVisible();
});

// The walking caps each frame's step at 1/45 s, so on a machine without a graphics card (GitHub's runners draw a few
// frames a second) walking is many times slower: the walk tests wait for the distance, not for a fixed time.
test("you walk", async ({ page }) => {
  await openWorld(page);
  const you = () => page.evaluate(() => (window as unknown as { __walk: Walk }).__walk.getState().actions!.you()!);
  const before = await you();
  await page.keyboard.down("KeyW");
  await expect.poll(async () => { const at = await you(); return Math.hypot(at[0] - before[0], at[1] - before[1]); }, { timeout: 60_000 }).toBeGreaterThan(1);
  await page.keyboard.up("KeyW");
});

test("a step plays", async ({ page }) => {
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Done" }).first().click();
  await expect(page.getByText(/^Done: /)).toBeVisible();
  await openWorld(page);
  await expect(page.locator(".purse").first()).toHaveText(/^[1-9]\d* stars?$/);
  const beat = page.locator(".walk-beat").first();
  const noted = await beat.textContent();
  await page.getByRole("button", { name: /^Take this step/ }).first().click();
  await expect(page.locator(".scene-line")).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Skip" }).click();
  await expect(beat).not.toHaveText(noted ?? "");
});

test("a door opens", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "desktop only");
  await openWorld(page);
  const door = DOORS.find((d) => d.key === "hut")!;
  // Stand at the door rather than walk there: walking is the walk test's job, and a runner with no graphics card
  // draws so few frames that crossing the island takes minutes.
  await page.evaluate((at) => (window as unknown as { __walk: Walk }).__walk.getState().actions!.placeAt(at), door.at);
  const goIn = page.getByRole("button", { name: "Go in" });
  await expect(goIn).toBeVisible({ timeout: 30_000 });
  await goIn.dblclick();
  const goOut = page.getByRole("button", { name: "Go out" });
  await expect(goOut).toBeVisible({ timeout: 10_000 });
  await goOut.click();
  await expect(goIn).toBeVisible({ timeout: 10_000 });
});

test("a puzzle fills the phone", async ({ page }, info) => {
  test.skip(info.project.name !== "phone", "phone only");
  await page.goto("/puzzles");
  await page.getByRole("button", { name: "Start", exact: true }).first().click();
  // A type played for the first time shows How it works first.
  const first = page.getByRole("button", { name: "Start the puzzle" });
  await expect(page.locator(".puzzle-run").or(first)).toBeVisible();
  if (await first.isVisible()) await first.click();
  await expect(page.locator(".puzzle-run")).toBeVisible();
  await expect(page.locator(".tab-bar")).toBeHidden();
  await page.getByRole("button", { name: "Quit" }).click();
  await expect(page.locator(".puzzle-run")).toHaveCount(0);
  await expect(page.locator(".tab-bar")).toBeVisible();
});
