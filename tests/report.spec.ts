import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("PDF 생성과 전체 메뉴 접근성", async ({ page }) => {
  await page.goto("/#requirements");
  const result = page.waitForEvent("download", { timeout: 16000 });
  await page.getByText("PDF 다운로드").click();
  const file = await result;
  expect(file.suggestedFilename()).toBe("GradPilot-current.pdf");
  await file.saveAs("tmp/report.pdf");
  for (const path of [
    "requirements",
    "courses",
    "gpa",
    "planner",
    "explore",
    "explore/history",
    "intro",
  ]) {
    await page.goto(path === "intro" ? "/intro" : "/#" + path);
    await page.waitForTimeout(480);
    await page.screenshot({ path: "tmp/" + path.replace("/", "-") + ".png" });
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect
      .soft(
        result.violations.map((v) => [
          v.id,
          v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
        ]),
        path,
      )
      .toEqual([]);
  }
});
