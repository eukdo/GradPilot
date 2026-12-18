import { test, expect } from "@playwright/test";

test("가져오기에서 필수 오류만 정리하고 재수강을 제외한 누적 취득학점을 대조한다", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#courses");
  await page.getByText("가져오기", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("표·텍스트 붙여넣기").click();
  await dialog
    .getByLabel("성적표 텍스트")
    .fill(
      "학정번호,과목명,학점,성적,수강연도,수강학기\nEEE2010,기초회로이론,3,B0,2024,1학기\nEEE2010,기초회로이론,3,A0,2025,1학기\nEEE2040,디지털논리회로,3,F,2025,",
    );
  await dialog.getByText("붙여넣은 내역 검토").click();
  await dialog.getByRole("button", { name: "수정 필수 1개 보기" }).click();
  await expect(dialog.getByText("표시된 1개에 적용")).toBeVisible();
  await dialog.getByLabel("학기 일괄 변경").selectOption("2학기");
  await dialog.getByText("전체 행 보기").click();
  await expect(dialog.getByText("저장 후 누적 취득학점 · 3학점")).toBeVisible();
  const original = dialog.getByLabel("원본 누적 취득학점");
  await original.fill("6");
  await expect(dialog.getByText(/원본보다 3학점 적습니다/)).toBeVisible();
  await original.fill("3");
  await expect(dialog.getByText(/취득학점이 일치합니다/)).toBeVisible();
  await expect(dialog.getByText("3개 저장")).toBeDisabled();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.screenshot({ path: "tmp/review-qa.png" });
});

test("졸업 진단에서 학기 수별 부담과 계획을 비교한다", async ({ page }) => {
  await page.goto("/");
  await page.getByText("학적 설정", { exact: true }).click();
  await page.getByLabel("학과 및 전공").fill("전기전자공학부");
  await page.getByLabel("입학년도").selectOption("2022");
  await page.getByLabel("전공 유형").selectOption("단일전공 (NON-ABEEK)");
  await page.getByRole("button", { name: "이수 내역 등록하기" }).click();
  await expect(page.getByText("총 0과목")).toBeVisible();
  await page.goto("/#requirements");
  const check = page.getByRole("region", { name: "졸업 진단" });
  await check.getByLabel("나눠 들을 학기 수").selectOption("8");
  await expect(check.getByText("16.3학점")).toBeVisible();
  await page.getByText("계획 반영", { exact: true }).click();
  await expect(check.getByText("계획 및 이수 중 과목 통과 가정")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "tmp/diagnosis-qa.png" });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await check.getByRole("button", { name: /^전공 지정 과목 ·/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
