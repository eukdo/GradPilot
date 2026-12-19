import { test, expect } from "@playwright/test";

const course = (code: string, name: string, grade: string, term: string, category = "전공선택") => ({
  id: code + term,
  code,
  name,
  category,
  credits: 3,
  level: 3000,
  year: 2026,
  term,
  grade,
});
const data = {
  profile: {
    school: "연세대학교 신촌캠퍼스",
    department: "전기전자공학부",
    year: 2022,
    track: "단일전공",
    scale: 4.3,
  },
  courses: [
    course("EEE2050", "회로이론", "B+", "1학기", "전공기초"),
    course("EEE3100", "신호및시스템", "B0", "1학기"),
    course("EEE3310", "전자회로(2)", "A+", "2학기"),
    course("EEE3520", "통신이론", "A0", "2학기"),
    course("EEE4410", "반도체소자", "B+", "2학기"),
    course("UCE1105", "대학글쓰기", "P", "2학기", "필수교양"),
  ],
  plans: [{ id: "p1", name: "기본 계획", semesters: [] }],
  active: "p1",
  target: 4,
};
const saved = JSON.stringify({ app: "makhakgi", version: 1, demo: false, data });

test.skip(!!process.env.NEXT_PUBLIC_SUPABASE_URL, "Supabase 설정이 없을 때만 확인");

test("학기 회고는 최근 학기를 한 장으로 보여 주고 메모를 기억한다", async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem("makhakgi.v1.guest", v), saved);
  await page.goto("/#retro");
  await expect(page.getByRole("combobox")).toHaveValue("2026년 2학기");
  await expect(page.getByText("지난 학기보다 +0.72")).toBeVisible();
  await page.getByLabel("전자회로(2) 메모").fill("과제 많지만 제일 많이 배움");
  await page.reload();
  await expect(page.getByLabel("전자회로(2) 메모")).toHaveValue("과제 많지만 제일 많이 배움");
  await page.getByRole("combobox").selectOption("2026년 1학기");
  await expect(page.getByLabel("회로이론 메모")).toBeVisible();
});
