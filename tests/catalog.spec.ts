import { test, expect } from "@playwright/test";
test("교양 영역 필터, 옛 명칭, E5 정렬, 교차인정 안내", async ({ page }) => {
  await page.goto("/#explore");
  await page.getByLabel("교양 영역 필터").selectOption("정보와 기술");
  await expect(page.locator(".result h3").first()).toBeVisible();
  for (const text of await page.locator(".result .muted").allInnerTexts())
    expect(text).not.toContain("이수 구분 확인");
  await page.screenshot({ path: "tmp/catalog-area.png" });
  await page.getByRole("button", { name: "필터 초기화" }).click();
  await page.getByRole("button", { name: /이름 변경/ }).click();
  await page.getByLabel("과목명 또는 학정번호 검색").fill("기초인공지능");
  await expect(
    page.getByRole("heading", { name: /머신러닝 EEE3314/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /교양 교차인정/ }).click();
  await expect(page.getByText(/최대 2과목/)).toBeVisible();
  await page.getByRole("button", { name: "필터 초기화" }).click();
  await page.getByLabel("관심 분야 정렬").selectOption("인공지능과 머신러닝");
  await expect(page.locator(".result h3").first()).toContainText(
    /머신러닝|인공지능/,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "tmp/catalog-mobile.png" });
});
