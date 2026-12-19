"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { isSchoolUrl } = require("../services");
const { rowsOf, loginStateOf, filterShuttleRows, stableTerms, redact, loanLinkOf } = require("../school");

test("only Yonsei and LearnUs hosts open in school windows", () => {
  assert.ok(isSchoolUrl("https://portal.yonsei.ac.kr/ui/index.html"));
  assert.ok(isSchoolUrl("https://ys.learnus.org/my/"));
  assert.ok(!isSchoolUrl("https://yonsei.ac.kr.evil.com/"));
  assert.ok(!isSchoolUrl("javascript:alert(1)"));
  assert.ok(!isSchoolUrl("file:///C:/x"));
});

const snap = (grids, extra = {}) => ({ url: "https://underwood1.yonsei.ac.kr/", text: "", inputs: [], buttons: [], links: [], grids, ...extra });

test("grid rows are keyed by header", () => {
  const rows = rowsOf(snap([{ headers: ["출발", "시간", "잔여석"], rows: [["신촌", "08:30", "12"]] }]));
  assert.deepEqual(rows[0].fields, { 출발: "신촌", 시간: "08:30", 잔여석: "12" });
  assert.equal(rows[0].text, "신촌 | 08:30 | 12");
});

test("login state reads the page", () => {
  assert.equal(loginStateOf(snap([], { inputs: [{ type: "password" }] })), "login_required");
  assert.equal(loginStateOf(snap([], { text: "홍길동 로그아웃", buttons: ["로그아웃"] })), "connected");
  assert.equal(loginStateOf(snap([], { url: "https://portal.yonsei.ac.kr/", text: "" })), "login_required");
});

test("shuttle rows filter by time window and sort by preference", () => {
  const rows = rowsOf(
    snap([{ headers: ["편", "출발시간", "잔여석"], rows: [["1", "07:30", "3"], ["2", "08:40", "0"], ["3", "09:10", "8"], ["4", "12:00", "5"]] }]),
  );
  const out = filterShuttleRows(rows, { after: "08:00", before: "10:00", preferred: "09:00" });
  assert.deepEqual(out.map((r) => r.fields.편), ["3", "2"]);
});

test("stable terms skip seat and state columns", () => {
  const [row] = rowsOf(snap([{ headers: ["출발", "출발시간", "잔여석", "상태"], rows: [["신촌", "08:30", "12", "예약가능"]] }]));
  assert.deepEqual(stableTerms(row), ["신촌", "08:30"]);
});

test("personal numbers are hidden", () => {
  assert.equal(redact("학번 2022142000 010-1234-5678 a@b.com"), "학번 [번호] [전화] [메일]");
});

test("library hosts open in school windows and the loans link is found", () => {
  assert.ok(isSchoolUrl("https://library.yonsei.ac.kr/relation/seat"));
  const links = [
    { label: "대출연장 신청", url: "https://library.yonsei.ac.kr/x" },
    { label: "대출현황", url: "https://library.yonsei.ac.kr/mylibrary/charge" },
  ];
  assert.equal(loanLinkOf(snap([], { links })), "https://library.yonsei.ac.kr/mylibrary/charge");
  assert.equal(loanLinkOf(snap([], { links: [{ label: "공지사항", url: "https://library.yonsei.ac.kr/n" }] })), null);
});
