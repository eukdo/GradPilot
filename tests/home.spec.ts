import { test, expect, type Page } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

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
const saved = JSON.stringify({
  app: "makhakgi",
  version: 1,
  demo: false,
  data,
});

test.describe("Supabase 없이 (이 기기 저장)", () => {
  test.skip(!!url, "Supabase 설정이 없을 때만 확인");
  test("학적 정보를 저장했으면 시작하기 링크로 와도 학적 정보 창이 뜨지 않는다", async ({
    page,
  }) => {
    await page.addInitScript(
      (v) => localStorage.setItem("makhakgi.v1.guest", v),
      saved,
    );
    await page.goto("/#start");
    await expect(
      page.getByRole("heading", { name: "학업 대시보드" }),
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test.describe("내 계정", () => {
  test.skip(!url, "Supabase 설정이 있을 때만 확인");
  const user = "00000000-0000-0000-0000-000000000000";
  async function signedIn(page: Page) {
    // A stored, unexpired session lets getSession answer without a network call.
    const ref = new URL(url!).hostname.split(".")[0];
    const now = Math.floor(Date.now() / 1000);
    const session = {
      access_token: "test",
      refresh_token: "test",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: now + 3600,
      user: { id: user, aud: "authenticated" },
    };
    await page.addInitScript(
      ([key, value]) => localStorage.setItem(key, value),
      ["sb-" + ref + "-auth-token", JSON.stringify(session)],
    );
  }
  test.beforeEach(async ({ page }) => {
    await page.route(url! + "/**", (route) => route.abort());
  });

  test("로그인하지 않으면 로그인 화면만 보인다", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByLabel("아이디")).toBeVisible();
    await expect(page.getByText("회원가입")).toHaveCount(0);
    await expect(page.getByRole("navigation")).toHaveCount(0);
  });

  test("동기화된 기록이 있으면 서버 응답 전에 대시보드가 뜬다", async ({
    page,
  }) => {
    await signedIn(page);
    await page.addInitScript(
      ([key, v]) => localStorage.setItem(key, v),
      ["makhakgi.v1.cache." + user, saved],
    );
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "오늘 한눈에" }),
    ).toBeVisible();
    await expect(page.getByText("전기전자공학부").first()).toBeVisible();
  });
});
