import { readFileSync } from "node:fs";
import { test, expect, devices } from "@playwright/test";
import { parseBoardArticle } from "@/lib/board-article";

// 학부 게시판 공지는 학교 페이지가 960px 고정이라 아이폰에서 잘린다.
// 휴대폰에서는 앱 안의 리더로 폭에 맞춰 보여 준다.
test.use({
  viewport: devices["iPhone 15"].viewport,
  userAgent: devices["iPhone 15"].userAgent,
  hasTouch: true,
  isMobile: true,
});

const URL_ =
  "https://ee.yonsei.ac.kr/ee/community/academic_notice.do?mode=view&articleNo=486432";

test("department notice opens in a phone-width reader", async ({ page }) => {
  const article = parseBoardArticle(
    readFileSync("tests/fixtures/ee-article-image.html", "utf8"),
    URL_,
  );
  await page.route("**/api/notices", (r) =>
    r.fulfill({
      json: {
        notices: [
          {
            id: "ee-academic-486432",
            title: article.title,
            url: URL_,
            published: "2026-12-07 00:00",
            publisher: "전기전자공학부",
            excerpt: "",
            topics: ["장학"],
            board: "ee-academic",
            dates: [],
          },
        ],
        checked: "2026-12-18T02:00:00Z",
      },
    }),
  );
  await page.route("**/api/notices/article?**", (r) => r.fulfill({ json: article }));
  await page.goto("/");
  await page.getByRole("navigation", { name: "빠른 메뉴" }).getByRole("button", { name: "공지" }).click();
  await page.getByRole("link", { name: /HD현대 Future Builders/ }).first().click();
  const dialog = page.getByRole("dialog", { name: "공지" });
  await expect(dialog.getByRole("heading", { name: article.title })).toBeVisible();
  await expect(dialog.getByText("2026. 12. 2(수) ~ 12. 27(일)")).toBeVisible();
  await expect(dialog.getByRole("link", { name: /모집분야_2612\.pdf/ })).toBeVisible();
  // Nothing in the reader is wider than the phone.
  const overflow = await dialog
    .locator(".notice-reader")
    .evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});
