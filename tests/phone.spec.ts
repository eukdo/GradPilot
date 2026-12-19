import { test, expect, devices } from "@playwright/test";

// iPhone Safari tab: bottom tab bar, and the home-screen setup steps on
// 공지·마감 (a Safari tab has no PushManager until it is added to Home).
test.use({
  viewport: devices["iPhone 15"].viewport,
  userAgent: devices["iPhone 15"].userAgent,
  hasTouch: true,
  isMobile: true,
});

test("phone tab bar and home-screen app setup", async ({ page, request }) => {
  await page.addInitScript(() => {
    delete (window as { PushManager?: unknown }).PushManager;
  });
  await page.route("**/api/notices", (r) =>
    r.fulfill({ json: { notices: [], checked: "2026-12-18T02:00:00Z" } }),
  );
  await page.goto("/");
  const tabs = page.getByRole("navigation", { name: "빠른 메뉴" });
  await expect(tabs).toBeVisible();
  await tabs.getByRole("button", { name: "공지" }).click();
  await expect(page.getByRole("heading", { name: "공지·마감" })).toBeVisible();
  await expect(tabs.getByRole("button", { name: "공지" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByText("홈 화면에 추가", { exact: true })).toBeVisible();
  await tabs.getByRole("button", { name: "전체" }).click();
  await expect(page.getByRole("dialog", { name: "막학기" })).toBeVisible();

  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/" });
  expect((await request.get("/icons/icon-512.png")).ok()).toBe(true);
  expect((await request.get("/apple-icon.png")).ok()).toBe(true);
});

test("settings explain the Scriptable widget", async ({ page }) => {
  await page.route("**/api/notices", (r) =>
    r.fulfill({ json: { notices: [], checked: "2026-12-18T02:00:00Z" } }),
  );
  await page.goto("/");
  await page.getByRole("navigation", { name: "빠른 메뉴" }).getByRole("button", { name: "전체" }).click();
  await page.getByRole("button", { name: "설정", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "설정" });
  await expect(dialog.getByText("아이폰 위젯")).toBeVisible();
  await expect(dialog.getByText("Scriptable", { exact: true }).first()).toBeVisible();
});
