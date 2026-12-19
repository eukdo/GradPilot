import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import items from "./fixtures/yonsei-notices.json";

// The server reads the school's RSS; here the browser call is answered with
// notices shaped like the real feed (taken 2026-12-18).
const notices = (items as string[][]).map(
  ([title, link, published, publisher, excerpt], i) => ({
    id: String(i),
    title: title.replace(/\}$/, ""),
    url: "https://www.yonsei.ac.kr" + link.split("?")[0],
    published: published.slice(0, 16),
    publisher,
    excerpt,
    topics: /장학/.test(title) ? ["장학"] : [],
    dates:
      i === 3
        ? [{ date: "2027-01-15", kind: "마감", context: "신청 기간" }]
        : [],
  }),
);

test("오늘의 연세, 공지·마감, 마일리지, 학교 서비스", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-18T02:30:00Z"));
  await page.route("**/api/notices", (r) =>
    r.fulfill({ json: { notices, checked: "2026-12-18T02:00:00Z" } }),
  );
  await page.goto("/");
  // An empty guest record still starts with the onboarding screen.
  await page
    .getByRole("button", { name: "공지·마감", exact: true })
    .first()
    .click();
  await expect(page.getByRole("heading", { name: "공지·마감" })).toBeVisible();
  await expect(page.getByText("D-28").first()).toBeVisible();
  await page.getByRole("button", { name: "장학", exact: true }).click();
  await expect(page.getByText("대표홈페이지 서비스 일시 중지")).toHaveCount(0);
  const axe = await new AxeBuilder({ page }).include("main").analyze();
  expect(
    axe.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);

  await page.getByRole("button", { name: "마일리지", exact: true }).click();
  await page.getByRole("button", { name: "과목 추가" }).click();
  await page.getByLabel("과목명").fill("회로이론");
  await page.getByLabel("지난 커트라인").fill("30");
  await expect(
    page.getByText("지난 커트라인", { exact: false }).last(),
  ).toBeVisible();
  await expect(page.getByText(/\/ 72 사용/)).toBeVisible();

  await page.getByRole("button", { name: "학교 서비스", exact: true }).click();
  await expect(page.getByRole("link", { name: /LearnUs/ })).toHaveAttribute(
    "href",
    "https://ys.learnus.org/",
  );
});
