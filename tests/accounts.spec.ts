import { test, expect, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

test("개인 계정 가입 · 게스트 가져오기 · 기기 간 동기화 · 비밀번호 변경 · 탈퇴", async ({
  browser,
  baseURL,
}) => {
  test.skip(
    process.env.GP_ACCOUNT_TEST !== "1",
    "전용 시험 계정을 생성하는 명시적 실행에서만 사용",
  );
  test.setTimeout(120000);
  test
    .info()
    .annotations.push({
      type: "privacy",
      description: "생성한 임시 테스트 계정만 사용",
    });
  const id = "gptest" + randomBytes(7).toString("hex");
  const password = randomBytes(24).toString("hex");
  const next = randomBytes(24).toString("hex");
  const name = id + "@accounts.gradpilot.invalid";
  const origin = new URL(baseURL!).origin;
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
  const a = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  const b = await browser.newPage({ baseURL });
  for (const context of [a, b]) {
    context.setDefaultTimeout(12000);
    context.on("response", (r) => {
      const u = new URL(r.url());
      if (u.host === new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).host)
        console.log(u.pathname, r.status());
    });
    context.on("requestfailed", (r) => {
      if (r.url().includes("supabase.co"))
        console.log("연결 실패", r.failure()?.errorText);
    });
  }
  const dialog = (p: Page) => p.getByRole("dialog");
  async function login(p: Page, pw: string) {
    await p.goto("/#login");
    await dialog(p).getByLabel("아이디", { exact: true }).fill(id);
    await dialog(p).getByLabel("비밀번호", { exact: true }).fill(pw);
    await dialog(p).getByRole("button", { name: "내 계정으로 로그인" }).click();
    await expect(dialog(p)).toBeHidden({ timeout: 13000 });
  }
  let deleted = false;
  try {
    await a.goto("/");
    await a.getByText("과목 추가", { exact: true }).click();
    await dialog(a).locator('input[data-field="code"]').fill("EEE3310");
    await dialog(a)
      .getByRole("combobox", { name: "성적", exact: true })
      .selectOption("A0");
    await dialog(a).getByText("저장", { exact: true }).click();
    await expect(a.getByText("총 1과목")).toBeVisible();
    await a.getByRole("button", { name: "로그인", exact: true }).click();
    await dialog(a).getByRole("button", { name: "회원가입" }).click();
    await a.screenshot({
      path: "tmp/account-mobile.png",
      animations: "disabled",
    });
    expect(
      await dialog(a).evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await dialog(a).getByLabel("아이디", { exact: true }).fill(id);
    await dialog(a).getByLabel("비밀번호", { exact: true }).fill(password);
    await dialog(a).getByLabel("비밀번호 확인").fill(password);
    await dialog(a).getByRole("checkbox").check();
    const response = a.waitForResponse(
      (r) =>
        r.url().endsWith("/functions/v1/gradpilot-account") &&
        r.request().method() === "POST",
      { timeout: 15000 },
    );
    await dialog(a).getByRole("button", { name: "계정 만들기" }).click();
    expect((await response).status()).toBe(200);
    await a
      .getByRole("button", { name: /이 기기에 게스트 기록/ })
      .click({ timeout: 14000 });
    await dialog(a).getByText("이 기기의 게스트 데이터 가져오기").click();
    await dialog(a).getByText("계정에 가져오기", { exact: true }).click();
    await expect(a.getByRole("banner").getByText("동기화 완료")).toBeVisible({
      timeout: 12000,
    });
    await login(b, password);
    await b.goto("/#courses");
    await expect(b.getByLabel("제어공학 삭제")).toBeVisible();
    await b.reload();
    await expect(b.getByLabel("제어공학 삭제")).toBeVisible();
    await b.getByRole("banner").getByText("동기화 완료").click();
    await dialog(b).getByRole("button", { name: "비밀번호 변경" }).click();
    await dialog(b).getByLabel("현재 비밀번호").fill(password);
    await dialog(b).getByLabel("새 비밀번호").fill(next);
    await dialog(b).getByLabel("비밀번호 확인").fill(next);
    await dialog(b).getByText("비밀번호 저장").click();
    await expect(dialog(b).getByText("비밀번호를 변경했습니다.")).toBeVisible({
      timeout: 12000,
    });
    await dialog(b).getByRole("button", { name: "로그아웃", exact: true }).click();
    await expect(b.getByRole("banner").getByText("로그인")).toBeVisible();
    await expect(b.getByLabel("제어공학 삭제")).toHaveCount(0);
    await login(b, next);
    await b.getByRole("banner").getByText("동기화 완료").click();
    await dialog(b).getByText("회원 탈퇴", { exact: true }).click();
    await dialog(b).getByLabel("현재 비밀번호").fill(password);
    await dialog(b).getByRole("checkbox").check();
    await dialog(b).getByText("계정 영구 삭제").click();
    await expect(dialog(b).getByRole("alert")).toContainText("비밀번호", {
      timeout: 10000,
    });
    await dialog(b).getByLabel("현재 비밀번호").fill(next);
    await dialog(b).getByText("계정 영구 삭제").click();
    await expect(b.getByRole("banner").getByText("로그인")).toBeVisible({
      timeout: 12000,
    });
    deleted = true;
    expect(
      (await db.auth.signInWithPassword({ email: name, password: next })).error,
    ).toBeTruthy();
  } finally {
    await a.close();
    await b.close();
    if (!deleted) {
      for (const pw of [next, password]) {
        const { data } = await db.auth.signInWithPassword({
          email: name,
          password: pw,
        });
        if (!data.session) continue;
        const rm = await fetch(
          process.env.NEXT_PUBLIC_SUPABASE_URL +
            "/functions/v1/gradpilot-account",
          {
            method: "POST",
            headers: {
              apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
              Origin: origin,
              Authorization: "Bearer " + data.session.access_token,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              action: "delete",
              id: data.user!.id,
              password: pw,
            }),
          },
        );
        console.log("test cleanup", rm.status);
        break;
      }
    }
  }
});
