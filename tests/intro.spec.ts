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

test("학적 정보를 저장한 사용자는 시작하기 링크로 와도 학적 정보 창이 뜨지 않는다", async ({
  page,
}) => {
  const data = {
    profile: {
      school: "연세대학교 신촌캠퍼스",
      department: "전기전자공학부",
      year: 2022,
      track: "단일전공",
      scale: 4.3,
    },
    courses: [],
    plans: [{ id: "p1", name: "기본 계획", semesters: [] }],
    active: "p1",
    target: 4,
  };
  await page.addInitScript(
    (v) => localStorage.setItem("gradpilot.v1.guest", v),
    JSON.stringify({ app: "gradpilot", version: 1, demo: false, data }),
  );
  await page.goto("/#start");
  await expect(
    page.getByRole("heading", { name: "학업 대시보드" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
