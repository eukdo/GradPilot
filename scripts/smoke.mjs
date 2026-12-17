// Use a fresh, isolated browser and an empty record to check the live site.
import { chromium } from "@playwright/test";
import { strict as assert } from "node:assert";
const url = new URL(process.argv[2]);
if (
  !url.hostname.endsWith(".tmp.now") &&
  !url.hostname.endsWith(".vercel.app") &&
  !["localhost", "127.0.0.1"].includes(url.hostname)
)
  throw Error("Expected a GradPilot deployment");
const b = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
});
try {
  const page = await b.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400)
      errors.push(r.status() + " " + r.url().split("?")[0]);
  });
  const r = await page.goto(url.href, { waitUntil: "domcontentloaded" });
  console.log(r.status(), await page.title());
  assert.equal(r.status(), 200);
  await page.getByText("이수 내역을 등록해 보세요").waitFor({ timeout: 15000 });
  assert(
    !/김민준|데모 계정|DEMO001/.test(await page.locator("body").innerText()),
  );
  await page.screenshot({ path: "tmp/live.png" });
  await page.getByRole("button", { name: /AI 수강 설계/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("반도체와 소자").click();
  await dialog.getByText("추천 계획 미리보기").click();
  await dialog.getByText("새 계획으로 저장").waitFor();
  await page.screenshot({ path: "tmp/live-plan.png" });
  await dialog.getByText("새 계획으로 저장").click();
  await page.reload();
  await page
    .getByRole("heading", { name: "AI 수강 계획 2" })
    .waitFor({ timeout: 12000 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url.origin + "/intro/");
  await page.getByText("무료로 시작하기").waitFor();
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= 390),
  );
  await page.goto(url.href);
  await page.getByRole("heading", { name: "학업 대시보드" }).waitFor();
  await page.getByText("성적표 가져오기", { exact: true }).click();
  await page.getByRole("dialog").waitFor();
  for (const file of [
    "build/pdf.worker.min.mjs",
    "kor.traineddata.gz",
    "worker.min.js",
    "Regular.ttf",
  ]) {
    const h = await page.request.head(url.origin + "/readers/" + file);
    console.log(file, h.status(), h.headers()["content-type"]);
    assert.equal(h.status(), 200);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Clean home, AI plan, persistence, mobile, transcript picker and assets OK",
  );
} finally {
  await b.close();
}
