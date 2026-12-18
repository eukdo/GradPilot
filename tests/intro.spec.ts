import { test, expect } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

test("게스트는 소개 화면을 본다", async ({ page }) => {
  await page.goto("/intro");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "막학기까지 남은 학점",
  );
});

test.describe("로그인 상태", () => {
  test.skip(!url, "Supabase 설정이 있을 때만 확인");
  test.beforeEach(async ({ page }) => {
    // A stored, unexpired session lets getSession answer without a network call.
    const ref = new URL(url!).hostname.split(".")[0];
    const now = Math.floor(Date.now() / 1000);
    const session = {
      access_token: "test",
      refresh_token: "test",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: now + 3600,
      user: {
        id: "00000000-0000-0000-0000-000000000000",
        aud: "authenticated",
      },
    };
    await page.route(url! + "/**", (route) => route.abort());
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key, value),
      ["sb-" + ref + "-auth-token", JSON.stringify(session)],
    );
  });

  test("소개 화면 대신 대시보드로 이동한다", async ({ page }) => {
    await page.goto("/intro");
    await expect(page).toHaveURL(/\/$/);
  });

  test("앱 안의 소개 링크로는 소개 화면을 볼 수 있다", async ({ page }) => {
    await page.goto("/intro?about");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "막학기까지 남은 학점",
    );
  });
});
