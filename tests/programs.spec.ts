import { test, expect } from "@playwright/test";
test("2026 경영학과 학적에서 성적표 분류와 AI 설계가 이어진다", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("학적 설정", { exact: true }).click();
  await page.getByLabel("입학년도").selectOption("2026");
  await page.getByLabel("학과 목록").selectOption("경영학과");
  await expect(page.getByText(/총 126학점 · 전공 48학점/)).toBeVisible();
  await page.getByRole("button", { name: "이수 내역 등록하기" }).click();
  await page.getByText("가져오기", { exact: true }).click();
  await page.locator("input[type=file]").setInputFiles({
    name: "courses.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "학정번호,과목명,학점,성적,수강연도,수강학기\nBIZ1101,회계원리(1),3,A0,2026,1학기",
    ),
  });
  await expect(
    page.getByRole("combobox", { name: "이수 구분", exact: true }).last(),
  ).toHaveValue("전공기초");
  await page.getByLabel(/원본과 비교/).check();
  await page.getByText("1개 저장").click();
  await expect(page.getByText("총 1과목")).toBeVisible();
  await page.goto("/#requirements");
  await expect(page.getByText(/3 \/ 48학점/)).toBeVisible();
  await page.goto("/#planner");
  await page.getByText("AI 수강 설계", { exact: true }).click();
  await page
    .getByRole("group", { name: /전공 관심 분야/ })
    .getByRole("button", { name: "회계와 재무" })
    .click();
  await page.getByLabel("학기당 교양 목표").selectOption("6");
  await page.getByText("추천 계획 미리보기").click();
  const modal = page.getByRole("dialog");
  await expect(modal.getByText(/^교양 [1-9][0-9]*학점$/)).toHaveCount(2);
  await expect(modal.getByText(/필수교양 · /).first()).toBeVisible();
  await modal.getByText("조건 수정").click();
  await expect(page.getByLabel("학기당 교양 목표")).toHaveValue("6");
  await page.getByText("추천 계획 미리보기").click();
  await expect(modal.getByText(/BIZ\d{4}/).first()).toBeVisible();
  await expect(modal.getByText(/BIZ1101|EEE\d{4}/)).toHaveCount(0);
  await page.getByText("새 계획으로 저장").click();
  await expect(
    page.getByRole("heading", { name: "AI 수강 계획 2" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^교양 [1-9][0-9]*학점$/)).toHaveCount(2);
  await expect(
    page.getByRole("heading", { name: "AI 수강 계획 2" }),
  ).toBeVisible();
});
