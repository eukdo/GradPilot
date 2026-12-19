import { test, expect } from "@playwright/test";

// The desktop bridge is stubbed with rows shaped like the library's tables;
// the real screens are read inside the Electron app.
test.use({ deviceScaleFactor: process.env.SHOT ? 2 : 1 });

test("도서관 좌석·대출 현황 (데스크톱 앱)", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-19T02:30:00Z"));
  await page.route("**/api/notices", (r) => r.fulfill({ json: { notices: [], checked: "" } }));
  await page.addInitScript(() => {
    const row = (fields: Record<string, string>) => ({ fields, text: Object.values(fields).join(" | ") });
    const opened: string[] = [];
    (window as unknown as { __opened: string[] }).__opened = opened;
    (window as unknown as { yonseiDesktop: unknown }).yonseiDesktop = {
      version: 2,
      status: async () => ({ hasLogin: true, cookieCount: 4, openWindows: 0 }),
      open: async (t: string) => (opened.push(t), true),
      signOut: async () => ({ hasLogin: false, cookieCount: 0, openWindows: 0 }),
      capture: async () => null,
      savePdf: async () => null,
      onCaptured: () => () => {},
      links: async () => ({}),
      read: async (route: string) =>
        route === "library_seats"
          ? {
              state: "ok",
              rows: [
                ["중앙도서관 제1열람실", "240", "198", "42"],
                ["중앙도서관 제2열람실", "180", "171", "9"],
                ["노트북열람실", "96", "96", "0"],
                ["학술정보관 미디어존", "60", "21", "39"],
              ].map(([a, b, c, d]) => row({ 열람실: a, 전체좌석: b, 사용좌석: c, 잔여좌석: d })),
              text: "",
            }
          : {
              state: "ok",
              url: "https://library.yonsei.ac.kr/mylibrary/charge",
              rows: [
                row({ 서명: "회로이론 (제10판)", 대출일: "2026.12.06", 반납예정일: "2026.12.20", 연장횟수: "0" }),
                row({ 서명: "Signals and Systems", 대출일: "2026.12.01", 반납예정일: "2026.12.29", 연장횟수: "1" }),
              ],
              text: "",
            },
    };
  });
  await page.goto("/");
  await page.getByRole("button", { name: "학교 서비스", exact: true }).click();
  await page.getByRole("tab", { name: "도서관" }).click();
  await page.getByRole("button", { name: "읽기" }).first().click();
  await expect(page.getByText("중앙도서관 제2열람실")).toBeVisible();
  await page.getByRole("button", { name: "읽기", exact: true }).click();
  await expect(page.getByText("D-1", { exact: true })).toBeVisible();
  await expect(page.getByText("회로이론 (제10판)")).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem("makhakgi.library.loans"));
  expect(saved).toContain("2026-12-20");
  if (process.env.SHOT)
    await page.locator("section.panel", { hasText: "도서관 좌석·대출" }).screenshot({ path: process.env.SHOT });
});
