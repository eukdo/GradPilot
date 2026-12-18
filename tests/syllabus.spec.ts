import { test, expect } from "@playwright/test";
test("계획 과목의 강의 정보에서 개설 기록과 강의계획서 바로가기 확인", async ({
  page,
}) => {
  await page.route("**/api/yonsei", (r) =>
    r.fulfill({ status: 503, body: "{}" }),
  );
  await page.goto("/");
  await page.getByText("학적 설정", { exact: true }).click();
  await page.getByLabel("입학년도").selectOption("2026");
  await page.getByLabel("학과 목록").selectOption("경영학과");
  await page.getByRole("button", { name: "이수 내역 등록하기" }).click();
  await page.goto("/#planner");
  await page.getByRole("button", { name: "AI 수강 설계", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("시작 연도").fill("2026");
  await dialog.getByLabel("설계 기간").selectOption("1");
  await dialog.getByLabel("시간표 적용 방식").selectOption("only");
  await dialog.getByText("추천 계획 미리보기").click();
  await dialog.getByText("새 계획으로 저장").click();
  await page
    .getByRole("button", { name: /강의 정보$/ })
    .first()
    .click();
  const info = page.getByRole("dialog", { name: "강의 정보" });
  await expect(
    info.getByText(/2026-\d학기 · 편람 · \d+개 분반/).first(),
  ).toBeVisible();
  await expect(
    info.getByText("교양 공지 연결 실패 · 저장된 자료 사용"),
  ).toBeVisible();
  await expect(info.getByText(/아직 평가가 없습니다/)).toBeVisible();
  await expect(
    info.getByText("로그인하면 이수한 과목을 평가할 수 있어요."),
  ).toBeVisible();
  const link = info.getByRole("link", { name: /강의계획서 보기$/ });
  await expect(link).toHaveAttribute("href", /underwood1\.yonsei\.ac\.kr/);
  await expect(link).toHaveAttribute("target", "_blank");
});
