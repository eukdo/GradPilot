import { test, expect } from "@playwright/test";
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
