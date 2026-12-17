import { test, expect } from "@playwright/test";
const file = (i: number, contents: string) => ({
  name: "semester" + i + ".csv",
  mimeType: "text/csv",
  buffer: Buffer.from("학정번호,성적,수강연도,학기\n" + contents),
});
test("네 학기 일괄 등록, 누적 자료 중복 처리, 실패 격리 및 명시적 교체", async ({
  page,
}) => {
  await page.goto("/#courses");
  const modal = page.getByRole("dialog");
  const start = () => page.getByText("가져오기", { exact: true }).click();
  const save = async (n: number) => {
    await modal.getByLabel(/원본과 비교/).check();
    await modal.getByText(n + "개 저장", { exact: true }).click();
    await expect(modal).toBeHidden();
  };
  await start();
  const rows = [
    "EEE2010,A0,2023,1",
    "EEE2040,B+,2023,2",
    "EEE2030,B0,2024,1",
    "EEE2050,A+,2024,2",
  ];
  await modal
    .locator("input[type=file]")
    .setInputFiles(
      rows.map((_, i) => file(i, rows.slice(0, i + 1).join("\n"))),
    );
  await expect(modal.getByText("중복 6개 건너뜀")).toBeVisible();
  await expect(modal.getByText("2024년 2학기 · 1개")).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: "tmp/import-multi.png",
  });
  await save(4);
  await expect(page.getByText("총 4과목")).toBeVisible();
  await start();
  await modal
    .locator("input[type=file]")
    .setInputFiles([
      file(1, rows.join("\n")),
      file(2, "EEE2010,B0,2023,1\nEEE2010,A+,2025,1"),
      file(3, ""),
    ]);
  await expect(modal.getByText(/파일 3 · 과목을 찾지/)).toBeVisible();
  await expect(modal.getByText("중복 4개 건너뜀")).toBeVisible();
  await modal.getByRole("button", { name: "이 행으로 교체" }).click();
  await save(2);
  await page.reload();
  await expect(page.getByText("총 5과목")).toBeVisible();
  await expect(
    page
      .locator("tr")
      .filter({ hasText: "기초회로이론" })
      .filter({ hasText: "B0" }),
  ).toHaveCount(1);
});
test("포털 붙여넣기, 모바일 검토, 파일별 학기 적용", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#courses");
  const modal = page.getByRole("dialog");
  await page.getByText("가져오기", { exact: true }).click();
  await page.screenshot({
    animations: "disabled",
    path: "tmp/import-start.png",
  });
  await modal.getByText("표·텍스트 붙여넣기").click();
  await modal
    .getByLabel("성적표 텍스트")
    .fill("2023년 1학기\nEEE2010 A+\n2023년 2학기\n디지털논리회로 B+");
  await modal.getByText("붙여넣은 내역 검토").click();
  await expect(modal.getByText("2개 저장")).toBeDisabled();
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.screenshot({
    animations: "disabled",
    path: "tmp/import-small.png",
  });
  const brief = modal.getByRole("button", { name: /기초회로이론.*수정/ });
  await brief.click();
  await modal
    .getByRole("combobox", { name: "성적", exact: true })
    .selectOption("B0", { timeout: 6000 });
  await expect(
    modal.getByRole("button", { name: /기초회로이론.*B0.*접기/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByText("가져오기", { exact: true }).click();
  await modal
    .locator("input[type=file]")
    .setInputFiles([
      file(1, "EEE2040,B+,,\nEEE2010,A0,,"),
      file(2, "MAT1011,A0,2024,2"),
    ]);
  await modal.getByLabel("검토할 파일").selectOption("1");
  await modal.getByLabel("연도 일괄 변경").selectOption("2023");
  await modal.getByLabel("학기 일괄 변경").selectOption("1학기");
  await expect(modal.getByText("2023년 1학기 · 2개")).toBeVisible();
  await expect(modal.getByText("2024년 2학기 · 1개")).toBeVisible();
  await modal.getByLabel(/원본과 비교/).check();
  await modal.getByText("3개 저장", { exact: true }).click();
  await expect(page.getByText("총 3과목")).toBeVisible();
});
