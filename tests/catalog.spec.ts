import { test, expect } from "@playwright/test";
test("2027 예정 과목, 옛 명칭, E5 정렬, 교차인정 안내", async ({ page }) => {
  await page.goto("/#explore");
  await page.getByRole("button", { name: /2027 개설 예정/ }).click();
  await expect(page.getByText("검색 결과 3개", { exact: true })).toBeVisible();
  await expect(page.getByText("EEE4626", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "최초 개설 안내" }).first(),
  ).toHaveAttribute("href", "https://computing.yonsei.ac.kr/sub3_1.php");
  await page.screenshot({ path: "tmp/catalog-planned.png" });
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
  await page.getByRole("button", { name: /2027 개설 예정/ }).click();
  await page.waitForTimeout(350);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "tmp/catalog-mobile.png" });
});

test("개설 예정 과목 바로가기에서 첫 학기 계획 생성과 저장", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-16T06:00:00Z"));
  await page.goto("/#explore/2027");
  await expect(page.getByText("검색 결과 3개", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "2027년 1학기 만들기" }).click();
  await page
    .getByRole("button", { name: "언어인공지능 추가", exact: true })
    .click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "언어인공지능 추가됨" }),
  ).toBeDisabled();
  await page.goto("/#planner");
  await expect(page.getByText(/언어인공지능 · 실제 개설 여부/)).toBeVisible();
});
