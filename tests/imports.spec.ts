import { test, expect } from "@playwright/test";
import { Workbook } from "exceljs";
test("로컬 PDF, 이미지 OCR, XLSX 검토", async ({ page, context, baseURL }) => {
  test.setTimeout(90000);
  const source = await context.newPage();
  await source.setContent(
    '<div style="padding:30px;font:36px Arial">2024-1<br/>EEE2010 Circuit 3 A0</div>',
  );
  const pdf = await source.pdf();
  const screenshot = await source.locator("div").screenshot();
  const wb = new Workbook();
  wb.addWorksheet("성적").addRows([
    ["학정번호", "과목명", "학점", "성적", "수강연도", "수강학기"],
    ["EEE2010", "기초회로이론", 3, "A0", 2024, "1학기"],
  ]);
  await source.close();
  const external: string[] = [];
  page.on("request", (r) => {
    if (
      r.url().startsWith("http") &&
      new URL(r.url()).origin !== new URL(baseURL!).origin
    )
      external.push(r.url());
  });
  page.on("pageerror", (e) => console.error(e));
  await page.goto("/#courses");
  for (const f of [
    {
      name: "sample.xlsx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(await wb.xlsx.writeBuffer()),
    },
    { name: "sample.pdf", mimeType: "application/pdf", buffer: pdf },
    { name: "sample.png", mimeType: "image/png", buffer: screenshot },
  ]) {
    await page.getByText("가져오기", { exact: true }).click();
    await page.locator("input[type=file]").setInputFiles(f);
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByText("1개 저장"), f.name).toBeDisabled({
      timeout: 23000,
    });
    await expect(dlg.locator('input[data-field="code"]')).toHaveValue("EEE2010");
    await page.keyboard.press("Escape");
  }
  expect(external).toEqual([]);
});
