import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("반응형 홈과 접근성", async ({ page }) => {
  page.on("pageerror", (e) => console.error(e));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "학업 대시보드" }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => true));
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [1024, 768],
    [390, 844],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(450);
    await page.screenshot({ path: "tmp/home" + width + ".png" });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
  }
  for (const theme of ["light", "dark"]) {
    if (theme === "dark")
      await page.getByRole("button", { name: "다크 모드" }).click();
    await page.waitForTimeout(300);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect
      .soft(
        result.violations.map((v) => [
          v.id,
          v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
        ]),
      )
      .toEqual([]);
  }
});
