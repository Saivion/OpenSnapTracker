import { test, expect } from "@playwright/test";
for (const width of [390, 1366]) {
  test("deck and statistics at " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "OpenSnapTracker" })).toBeVisible();
    if (process.env.SHOTS) await page.screenshot({ path: "../home" + width + ".png" });
    await page.getByText("Try the builder", { exact: false }).click();
    await page.getByLabel("Energy cost").selectOption("1");
    await page.getByLabel("Search cards").fill("Yondu");
    await expect(page.locator(".grid button")).toHaveCount(1);
    await page.locator(".grid button").click();
    await expect(page.getByText("Deck · 1/12")).toBeVisible();
    await page.getByText("Example", { exact: true }).click();
    await page.getByText("Export deck").click();
    const block = await page.getByLabel("Exported deck").inputValue();
    await page.getByText("Clear", { exact: true }).click();
    await page.getByLabel("Deck code", { exact: true }).fill(block);
    await page.getByText("Import", { exact: true }).click();
    await expect(page.getByText("Deck · 12/12")).toBeVisible();
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(width);
    await page.getByRole("link", { name: "Statistics" }).click();
    await page.getByRole("slider").first().fill("30");
    await expect(page.getByText("Provisional.", { exact: false })).toBeVisible();
    await expect(page.locator("footer")).toContainText("Second Dinner");
  });
}
