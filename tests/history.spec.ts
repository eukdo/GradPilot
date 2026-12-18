import { test, expect } from "@playwright/test";
test("타 학과 신규 학생은 대학요람에서 교양과 전공 과목을 찾아 이수 내역에 추가할 수 있다", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("학적 설정", { exact: true }).click();
  await page.getByLabel("학과 및 전공").fill("경제학부");
  await page.getByLabel("입학년도").selectOption("2024");
  await page.getByRole("button", { name: "이수 내역 등록하기" }).click();
  await expect(page.getByText("총 0과목")).toBeVisible();
  // 과목 탐색은 모든 학과가 같은 화면을 쓰고, 연도별 대학요람은 별도 바로가기로 연다.
  await page
    .getByRole("navigation")
    .getByText("과목 탐색", { exact: true })
    .click();
  await expect(page).toHaveURL(/#explore$/);
  await page.goto("/#explore/history");
  await page.getByLabel("대학요람 연도").selectOption("2023");
  await page.getByLabel("교양 영역 필터").selectOption("체육과건강");
  await page.getByLabel("대학요람 검색").fill("배드 민턴");
  await expect(page.getByRole("heading", { name: "배드민턴" })).toBeVisible();
  await expect(page.getByRole("link", { name: /요람 PDF/ })).toHaveAttribute(
    "href",
    /982035\/download.do#page=399/,
  );
  await page.getByRole("button", { name: /전 학과 학정번호/ }).click();
  await page.getByLabel("대학요람 검색").fill("BIZ1101");
  await expect(
    page.getByRole("heading", { name: "회계원리(1)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /회계원리.*이수 입력/ }).click();
  const modal = page.getByRole("dialog");
  await expect(
    modal.getByRole("combobox", { name: "이수 구분", exact: true }),
  ).toHaveValue("미분류");
  await modal
    .getByRole("combobox", { name: "이수 구분", exact: true })
    .selectOption("전공기초");
  await modal
    .getByRole("combobox", { name: "성적", exact: true })
    .selectOption("A0");
  await modal
    .getByRole("combobox", { name: "학기", exact: true })
    .selectOption("1학기");
  await modal.getByText("저장", { exact: true }).click();
  await expect(modal).toBeHidden();
  await page.goto("/#requirements");
  await expect(
    page.getByText("확인 필요", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText(/130학점/)).toHaveCount(0);
  await expect(page.getByText(/3 \/ 126학점/)).toBeVisible();
  await page.goto("/#explore/history");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByLabel("대학요람 검색")).toBeVisible();
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.screenshot({ path: "tmp/history-mobile.png" });
});
test("전 학과 공통 학기 계획에 대학요람 과목 추가", async ({ page }) => {
  await page.goto("/#planner");
  await page.getByText("학기 추가", { exact: true }).click();
  await page.getByText("학기 저장").click();
  await page.getByText("과목 추가", { exact: true }).first().click();
  const dlg = page.getByRole("dialog");
  await dlg.getByRole("button", { name: "대학요람에서 과목 선택" }).click();
  await dlg.getByRole("button", { name: /전 학과 학정번호/ }).click();
  await dlg.getByLabel("대학요람 검색").fill("KOR1001");
  await dlg
    .getByRole("button", { name: "한국어문학의이해 계획에 선택" })
    .click();
  await expect(dlg.getByPlaceholder("학정번호", { exact: true })).toHaveValue(
    "KOR1001",
  );
  await dlg.getByText("계획에 추가", { exact: true }).click();
  await expect(page.getByLabel("한국어문학의이해 이동")).toBeVisible();
});
