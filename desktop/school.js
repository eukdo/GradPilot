// School automation inside the app's own Yonsei windows. Ported from the
// browser bridge in mrcha033/yonsei-skills (MIT): read the official screens,
// fill search forms, and press a write button (셔틀 예약 등) only once, after
// the student confirms the exact item in a native dialog.
"use strict";

const { dialog } = require("electron");
const { isSchoolUrl } = require("./services");

const PORTAL = "https://portal.yonsei.ac.kr/ui/index.html";
const UNDERWOOD = "https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initPageWork.do";
const SHUTTLE = "https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?link=shuttle";
const SPACE = "https://space.yonsei.ac.kr/";
const LEARNUS = "https://ys.learnus.org/my/";
const LEARNUS_UPCOMING = "https://ys.learnus.org/calendar/view.php?view=upcoming";
const ATTENDANCE = "https://ysrollbook.yonsei.ac.kr/";
const LINK_MAP = "https://portal.yonsei.ac.kr/portal/MainCtr/findLinkInfo.do";
// 학술문화처 도서관. Login goes through the Yonsei SSO, so a portal login
// usually carries over. Seat status lives at /relation/seat.
const LIBRARY = "https://library.yonsei.ac.kr/";
const LIBRARY_LOGIN = "https://library.yonsei.ac.kr/login";
const LIBRARY_SEATS = "https://library.yonsei.ac.kr/relation/seat";
// Menu labels for "my loans" on the library site, newest wording first.
const LOAN_LINK = /대출\s*현황|대출\s*조회|대출\s*\/\s*반납|대출\s*내역|current\s*loans|checked\s*out|charges?/i;

// Underwood menu: [category, item] as shown in the left menu.
const MENU_ROUTES = {
  scholarships: ["장학", "학생장학신청"],
  mileage: ["수업", "마일리지신청내역"],
  classes: ["수업", "수강신청내역"],
  graduation: ["졸업", "학점취득현황조회"],
  graduation_audit: ["졸업", "졸업예비사정조회"],
  teaching: ["교직", "교직이수내역조회"],
  grades: ["성적", "성적조회"],
};

const SPACE_FIELDS = {
  date: ["이용일자", "사용일자", "예약일자", "일자"],
  start: ["시작시간", "사용시작", "이용시작"],
  end: ["종료시간", "사용종료", "이용종료"],
  headcount: ["사용인원", "이용인원", "신청인원", "인원"],
  purpose: ["사용목적", "이용목적", "신청사유", "목적"],
  building: ["건물", "건물명"],
  equipment: ["필요장비", "기자재", "장비"],
  organizer: ["주최자", "신청자", "단체명"],
  contact: ["연락처", "휴대전화", "전화번호"],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const compact = (s) => norm(s).replace(/\s+/g, "").toLowerCase();

/** Hide personal numbers, phone numbers and e-mail addresses in page text. */
function redact(text) {
  return String(text || "")
    .replace(/\b\d{8,12}\b/g, "[번호]")
    .replace(/\b01[016789][-\s]?\d{3,4}[-\s]?\d{4}\b/g, "[전화]")
    .replace(/\b[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, "[메일]");
}

// Runs in every frame. Reads grids (eXbuilder .cl-grid, ARIA grids, tables).
const SNAPSHOT = `(() => {
  const uniq = (v) => [...new Set(v.filter(Boolean))];
  const text = (el) => String(el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim();
  const visible = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
  const grids = [...document.querySelectorAll('.cl-grid,[role="grid"],table')]
    .filter((g) => visible(g) && !g.parentElement?.closest('.cl-grid,[role="grid"],table'))
    .slice(0, 30)
    .map((g) => {
      const headers = uniq([...g.querySelectorAll('.cl-grid-header .cl-grid-cell,[role="columnheader"],thead th')].map(text));
      const rows = [...g.querySelectorAll('.cl-grid-row,[role="row"],tbody tr,tr')]
        .filter((r) => !r.closest('.cl-grid-header,thead') && !r.querySelector('[role="columnheader"]'))
        .slice(0, 300)
        .map((r) => {
          const sel = '.cl-grid-cell,[role="gridcell"],td,th';
          const cells = [...r.querySelectorAll(sel)].filter((c) => !c.parentElement?.closest(sel) || c.parentElement.closest(sel) === r).map(text);
          return cells.some(Boolean) ? cells : [];
        })
        .filter((r) => r.length);
      return { headers, rows };
    })
    .filter((g) => g.rows.length);
  const inputs = [...document.querySelectorAll("input,textarea,select")].slice(0, 150).map((el) => ({ type: el.type || el.tagName.toLowerCase(), name: el.name || el.id || el.getAttribute("aria-label") || "" }));
  const links = [...document.querySelectorAll("a[href]")].slice(0, 300).map((a) => ({ label: text(a), url: a.href })).filter((l) => l.label && l.url.startsWith("http"));
  const buttons = uniq([...document.querySelectorAll('button,.cl-button,[role="button"],[role="tab"],.cl-tabfolder-item')].filter(visible).map(text)).slice(0, 120);
  return { url: location.href, title: document.title, text: document.body ? document.body.innerText : "", grids, inputs, links, buttons };
})()`;

/** Turns a snapshot's grids into row objects keyed by header. */
function rowsOf(snapshot) {
  const out = [];
  snapshot.grids.forEach((g, gi) => {
    g.rows.forEach((values, ri) => {
      const fields = {};
      if (g.headers.length && values.length <= g.headers.length)
        values.forEach((v, i) => (fields[g.headers[i]] = v));
      else values.forEach((v, i) => (fields["열" + (i + 1)] = v));
      out.push({ grid: gi, row: ri, fields, text: values.filter(Boolean).join(" | ") });
    });
  });
  return out;
}

function loginStateOf(snap) {
  const lowered = snap.text.toLowerCase();
  const host = (() => {
    try {
      return new URL(snap.url).hostname;
    } catch {
      return "";
    }
  })();
  if (snap.inputs.some((i) => String(i.type).toLowerCase() === "password")) return "login_required";
  if (/^(portal|underwood1)\.yonsei\.ac\.kr$/.test(host) && !snap.text.trim() && !snap.buttons.length)
    return "login_required";
  if (["로그아웃", "logout", "학사행정", "my courses", "대시보드"].some((m) => lowered.includes(m)))
    return "connected";
  if (["portal login", "로그인", "password", "비밀번호"].some((m) => lowered.includes(m)))
    return "login_required";
  return "unknown";
}

const minutes = (hhmm) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const rowMinutes = (row) => {
  const m = /\b(\d{1,2}):(\d{2})\b/.exec(row.text);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Filter and order shuttle rows like the plugin's prepare step. */
function filterShuttleRows(rows, { destination, after, before, preferred } = {}) {
  let out = rows.filter((r) => rowMinutes(r) !== null);
  if (destination) out = out.filter((r) => compact(r.text).includes(compact(destination)));
  const a = minutes(after);
  const b = minutes(before);
  if (a !== null) out = out.filter((r) => rowMinutes(r) >= a);
  if (b !== null) out = out.filter((r) => rowMinutes(r) <= b);
  const p = minutes(preferred);
  out.sort((x, y) =>
    p !== null
      ? Math.abs(rowMinutes(x) - p) - Math.abs(rowMinutes(y) - p)
      : rowMinutes(x) - rowMinutes(y),
  );
  return out;
}

/** Stable words for finding the same row again (skip seat/state columns). */
function stableTerms(row) {
  const skip = ["잔여", "좌석", "대기", "예약가능", "상태", "인원"];
  const stable = Object.entries(row.fields)
    .filter(([k, v]) => norm(v) && !skip.some((s) => k.includes(s)))
    .map(([, v]) => norm(v));
  return stable.length ? stable : Object.values(row.fields).map(norm).filter(Boolean);
}

/** The library's "my loans" menu link among a snapshot's links. */
function loanLinkOf(snap) {
  const hit = snap.links.find((l) => LOAN_LINK.test(l.label) && !/연장\s*신청|예약/.test(l.label));
  return hit ? hit.url : null;
}

/**
 * LearnUs (Moodle) deadlines the student still has to act on, from the same
 * calendar API the dashboard's 타임라인 block calls with the page's own
 * session key. Submitted assignments drop out of this list on Moodle's side.
 * Resolves to null when the page has no Moodle session (not signed in).
 */
const LEARNUS_API = `(async () => {
  const M = window.M;
  if (!M || !M.cfg || !M.cfg.sesskey) return null;
  const now = Math.floor(Date.now() / 1000);
  const call = async (args) => {
    const r = await fetch(M.cfg.wwwroot + "/lib/ajax/service.php?sesskey=" + M.cfg.sesskey + "&info=core_calendar_get_action_events_by_timesort", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify([{ index: 0, methodname: "core_calendar_get_action_events_by_timesort", args }]),
    });
    const j = await r.json();
    if (!Array.isArray(j) || !j[0] || j[0].error) throw new Error((j && j[0] && j[0].exception && j[0].exception.message) || "calendar api");
    return j[0].data.events || [];
  };
  let events;
  try {
    events = await call({ timesortfrom: now - 86400, timesortto: now + 60 * 86400, limitnum: 50 });
  } catch (e) {
    return { error: String(e && e.message || e) };
  }
  return {
    events: events.map((e) => ({
      id: String(e.id),
      name: e.activityname || e.name || "",
      type: e.modulename || e.eventtype || "",
      course: e.course ? e.course.fullnamedisplay || e.course.fullname || "" : "",
      url: (e.action && e.action.url) || e.url || "",
      due: (e.timesort || e.timestart || 0) * 1000,
      overdue: !!e.overdue,
    })),
  };
})()`;

/** Fallback: Moodle "upcoming events" page. The day link carries the date as ?time=epoch. */
const LEARNUS_EVENTS = `(() => {
  const t = (el) => (el ? String(el.innerText || "").replace(/\\s+/g, " ").trim() : "");
  return [...document.querySelectorAll('[data-type="event"], .eventlist .event')].slice(0, 100).map((ev) => {
    const name = t(ev.querySelector("h3, .name")) || ev.getAttribute("data-event-title") || "";
    const rows = [...ev.querySelectorAll(".row, .description > div")].map(t).filter(Boolean);
    const when = rows.find((r) => /\\d{1,2}:\\d{2}|오전|오후|AM|PM|월|일/.test(r)) || "";
    const course = t(ev.querySelector('a[href*="course/view.php"]'));
    const link = ev.querySelector('a[href*="/mod/"]');
    const day = ev.querySelector('a[href*="view=day"][href*="time="]');
    const clock = /(오전|오후|AM|PM)?\\s*(\\d{1,2}):(\\d{2})\\s*(AM|PM)?/i.exec(when);
    let due = null;
    const m = day && /[?&]time=(\\d+)/.exec(day.href);
    if (m && clock) {
      // The day link points at midnight (server time); add the shown clock.
      let h = Number(clock[2]);
      const ap = String(clock[1] || clock[4] || "").toUpperCase();
      if ((ap === "오후" || ap === "PM") && h < 12) h += 12;
      if ((ap === "오전" || ap === "AM") && h === 12) h = 0;
      const k = new Date(Number(m[1]) * 1000 + 9 * 3600000);
      due = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), h - 9, Number(clock[3]));
    }
    const type = (link && (/\\/mod\\/([a-z]+)\\//.exec(link.href) || [])[1]) || ev.getAttribute("data-event-component")?.replace(/^mod_/, "") || "";
    return { id: ev.getAttribute("data-event-id") || "", name, when, course, type, due, url: link ? link.href : "" };
  }).filter((e) => e.name);
})()`;

function createSchool({ openWindow, parentWindow }) {
  let worker = null;
  const selections = new Map();

  function getWorker(show) {
    if (!worker || worker.isDestroyed()) {
      worker = openWindow("about:blank", { show: false, title: "연세 작업 창" });
      worker.on("close", (e) => {
        // Keep the work window (and its page state) alive; just hide it.
        if (!worker.__quitting) {
          e.preventDefault();
          worker.hide();
        }
      });
    }
    if (show) {
      worker.show();
      worker.focus();
    }
    return worker;
  }

  async function evalFrames(wc, expr) {
    const out = [];
    for (const f of wc.mainFrame.framesInSubtree) {
      try {
        out.push(await f.executeJavaScript(expr, true));
      } catch {}
    }
    return out;
  }
  async function untilTrue(wc, expr) {
    for (const f of wc.mainFrame.framesInSubtree) {
      try {
        if (await f.executeJavaScript(expr, true)) return true;
      } catch {}
    }
    return false;
  }

  async function navigate(win, url, wait = 2000) {
    if (!isSchoolUrl(url)) throw new Error("학교 주소가 아니에요.");
    try {
      await win.webContents.loadURL(url);
    } catch {
      // Redirect chains (SSO) abort the first load; the page still settles.
    }
    await sleep(wait);
  }

  async function snapshot(win, after) {
    const parts = (await evalFrames(win.webContents, SNAPSHOT)).filter(Boolean);
    let text = parts.map((p) => p.text || "").join("\n");
    if (after && text.includes(after)) text = text.slice(text.lastIndexOf(after));
    return {
      url: win.webContents.getURL(),
      title: win.webContents.getTitle(),
      text: redact(text).split("\n").map(norm).filter(Boolean).join("\n").slice(0, 24000),
      grids: parts.flatMap((p) =>
        (p.grids || []).map((g) => ({
          headers: g.headers.map(redact),
          rows: g.rows.map((r) => r.map(redact)),
        })),
      ),
      inputs: parts.flatMap((p) => p.inputs || []),
      links: parts.flatMap((p) => p.links || []).filter((l) => isSchoolUrl(l.url)),
      buttons: parts.flatMap((p) => p.buttons || []),
    };
  }

  async function waitLogin(win, timeout = 6000) {
    const end = Date.now() + timeout;
    let state = "unknown";
    let requiredSince = 0;
    while (Date.now() < end) {
      state = loginStateOf(await snapshot(win));
      if (state === "connected") return state;
      if (state === "login_required") {
        requiredSince ||= Date.now();
        if (Date.now() - requiredSince > 1500) return state;
      } else requiredSince = 0;
      await sleep(300);
    }
    return state;
  }

  const clickTextExpr = (wanted, exact) => `(() => {
    const wanted = ${JSON.stringify(wanted)}, exact = ${JSON.stringify(exact)};
    const visible = (el) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
    const nodes = [...document.querySelectorAll('button,a,label,[role="button"],[role="tab"],[role="option"],[role="treeitem"],.cl-button,.cl-tabfolder-item,.cl-combobox-item,.cl-grid-row,.cl-tree-item,.cl-text')]
      .filter((el) => { const l = (el.innerText || el.textContent || el.getAttribute("aria-label") || "").trim(); return (exact ? l === wanted : l.includes(wanted)) && visible(el); })
      .sort((a, b) => a.children.length - b.children.length);
    if (!nodes.length) return false;
    nodes[0].click();
    return true;
  })()`;
  const clickText = (win, text, exact = true) =>
    untilTrue(win.webContents, clickTextExpr(text, exact));

  const fillExpr = (label, value) => `(() => {
    const label = ${JSON.stringify(label)}, value = ${JSON.stringify(value)};
    const n = (s) => String(s || "").replace(/\\s+/g, " ").trim();
    const fields = [...document.querySelectorAll("input,textarea,select")];
    let el = fields.find((x) => [x.getAttribute("aria-label"), x.getAttribute("placeholder"), x.name, x.id, x.title].some((v) => n(v).includes(label)));
    if (!el) {
      const lab = [...document.querySelectorAll(".label_search,.cl-output,label,th")].find((l) => n(l.innerText) === label || n(l.innerText).includes(label));
      const scope = lab && (lab.htmlFor ? document.getElementById(lab.htmlFor) : null) || lab?.nextElementSibling;
      el = scope && (scope.matches?.("input,textarea,select") ? scope : scope.querySelector?.("input,textarea,select"));
    }
    if (!el) return false;
    if (el.tagName === "SELECT") {
      const o = [...el.options].find((o) => n(o.textContent) === n(value) || n(o.value) === n(value) || n(o.textContent).includes(n(value)));
      if (!o) return false;
      el.value = o.value;
    } else {
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    }
    for (const t of ["input", "keyup", "change", "blur"]) el.dispatchEvent(new Event(t, { bubbles: true }));
    return true;
  })()`;
  const fill = (win, label, value) => untilTrue(win.webContents, fillExpr(label, value));

  async function fillAny(win, labels, value) {
    for (const l of labels) if (await fill(win, l, String(value))) return l;
    return null;
  }

  const clickRowExpr = (terms) => `(() => {
    const terms = ${JSON.stringify(terms)};
    const n = (s) => String(s || "").replace(/\\s+/g, " ");
    const row = [...document.querySelectorAll('.cl-grid-row,[role="row"],tbody tr')].find((el) => terms.every((t) => n(el.innerText).includes(t)));
    if (!row) return false;
    row.scrollIntoView({ block: "center" });
    (row.querySelector('input[type="radio"],input[type="checkbox"]') || row).click();
    return true;
  })()`;
  const clickRow = (win, terms) => untilTrue(win.webContents, clickRowExpr(terms));

  async function connected(win, url, wait) {
    await navigate(win, url, wait);
    const state = await waitLogin(win);
    if (state === "login_required") {
      win.show();
      win.focus();
    }
    return state;
  }

  async function openMenu(win, route) {
    const [category, item] = MENU_ROUTES[route];
    const state = await connected(win, UNDERWOOD, 2500);
    if (state === "login_required") return { state };
    if (!(await clickText(win, category))) return { state: "menu_not_found", missing: category };
    await sleep(500);
    if (!(await clickText(win, item))) return { state: "menu_not_found", missing: item };
    await sleep(2500);
    const snap = await snapshot(win, item);
    return { state: "ok", title: item, rows: rowsOf(snap), text: snap.text.slice(0, 6000) };
  }

  /** One read-only section of the daily briefing. */
  async function read(route) {
    const win = getWorker(false);
    if (MENU_ROUTES[route]) return openMenu(win, route);
    if (route === "portal") {
      const state = await connected(win, PORTAL, 2500);
      const snap = await snapshot(win);
      return { state: state === "connected" ? "ok" : state, title: "포털", rows: rowsOf(snap), text: snap.text.slice(0, 6000) };
    }
    if (route === "attendance") {
      const state = await connected(win, ATTENDANCE, 3000);
      if (state === "login_required") return { state };
      const snap = await snapshot(win);
      return { state: "ok", title: "전자출결", rows: rowsOf(snap), grids: snap.grids, text: snap.text.slice(0, 6000) };
    }
    if (route === "learnus") return readLearnUs(win, false);
    if (route === "library_seats" || route === "library_loans") return readLibrary(win, route);
    throw new Error("알 수 없는 항목: " + route);
  }

  // ---- LearnUs 과제·퀴즈 마감 (읽기만) ---------------------------------------
  async function readLearnUs(win, background) {
    await navigate(win, LEARNUS, 3000);
    let state = await waitLogin(win);
    if (state !== "connected" && (await clickText(win, "Portal Login", false))) {
      await sleep(2500);
      state = await waitLogin(win, 8000);
    }
    if (state === "login_required") {
      if (!background) {
        win.show();
        win.focus();
      }
      return { state };
    }
    const snap = await snapshot(win);
    const courses = [];
    const seen = new Set();
    for (const l of snap.links)
      if (l.url.includes("/course/view.php") && !seen.has(l.url)) {
        seen.add(l.url);
        courses.push({ name: l.label, url: l.url });
      }
    let events = null;
    let source = "api";
    try {
      const api = await win.webContents.executeJavaScript(LEARNUS_API, true);
      if (api && Array.isArray(api.events)) events = api.events;
    } catch {}
    if (!events) {
      source = "page";
      await navigate(win, LEARNUS_UPCOMING, 2500);
      events = (await evalFrames(win.webContents, LEARNUS_EVENTS)).flat().filter(Boolean);
    }
    events = events.filter((e) => !e.url || isSchoolUrl(e.url));
    return { state: "ok", title: "LearnUs", courses, events, source, readAt: Date.now() };
  }

  // Background refresh for the deadline list: its own hidden window, so it
  // never takes over the work window the student may be using, and it never
  // pops a login page up on its own.
  let learnusBusy = null;
  function learnusTasks() {
    if (learnusBusy) return learnusBusy;
    const win = openWindow("about:blank", { show: false, title: "LearnUs 마감 확인" });
    learnusBusy = readLearnUs(win, true)
      .catch((e) => ({ state: "error", error: String((e && e.message) || e) }))
      .finally(() => {
        learnusBusy = null;
        if (!win.isDestroyed()) win.destroy();
      });
    return learnusBusy;
  }

  // ---- 도서관 (읽기만) ----------------------------------------------------
  async function libraryLogin(win) {
    await navigate(win, LIBRARY, 3000);
    let state = await waitLogin(win, 8000);
    if (state === "connected") return state;
    // The library login page hands off to the Yonsei SSO; with a live portal
    // login it finishes by itself.
    await navigate(win, LIBRARY_LOGIN, 3500);
    state = await waitLogin(win, 8000);
    if (state !== "connected") {
      win.show();
      win.focus();
      return "login_required";
    }
    return state;
  }

  /** Waits until the single-page library screen has drawn something useful. */
  async function settled(win, words, timeout = 9000) {
    const end = Date.now() + timeout;
    let snap = await snapshot(win);
    while (Date.now() < end) {
      if (snap.grids.length || words.some((w) => snap.text.includes(w))) break;
      await sleep(600);
      snap = await snapshot(win);
    }
    return snap;
  }

  async function readLibrary(win, route) {
    if ((await libraryLogin(win)) === "login_required") return { state: "login_required" };
    if (route === "library_seats") {
      await navigate(win, LIBRARY_SEATS, 2500);
      const snap = await settled(win, ["잔여", "사용", "좌석"]);
      return { state: "ok", title: "열람실 좌석", url: snap.url, rows: rowsOf(snap), text: snap.text.slice(0, 8000) };
    }
    const home = await snapshot(win);
    const url = loanLinkOf(home);
    if (!url) return { state: "menu_not_found", missing: "대출현황" };
    await navigate(win, url, 2500);
    const snap = await settled(win, ["반납", "대출일", "Due"]);
    return { state: "ok", title: "대출현황", url: snap.url, rows: rowsOf(snap), text: snap.text.slice(0, 8000) };
  }

  // ---- 셔틀 --------------------------------------------------------------
  async function openShuttle(win) {
    const state = await connected(win, SHUTTLE, 3000);
    if (state === "login_required") return state;
    // Some sessions land on Underwood home: open the menu by name.
    const snap = await snapshot(win);
    if (!snap.text.includes("예약일자") && !snap.text.includes("출발지역")) {
      await clickText(win, "셔틀버스");
      await sleep(400);
      await clickText(win, "셔틀버스예약");
      await sleep(2500);
    }
    return "ok";
  }

  async function shuttleSearch(req) {
    const win = getWorker(false);
    if ((await openShuttle(win)) === "login_required") return { state: "login_required" };
    await clickText(win, "예약");
    await sleep(600);
    const applied = {
      origin: !!(await fill(win, "출발지역", req.origin)),
      date: !!(await fill(win, "예약일자", req.date)),
    };
    for (const b of ["조회", "검색"]) if (await clickText(win, b)) break;
    await sleep(2000);
    const snap = await snapshot(win, "셔틀버스예약");
    const rows = filterShuttleRows(rowsOf(snap), req).slice(0, 12);
    const context = JSON.stringify({ origin: req.origin, date: req.date });
    for (const [k, v] of selections) if (v.kind === "shuttle") selections.delete(k);
    const candidates = rows.map((r, i) => {
      const id = "s" + Date.now().toString(36) + i;
      selections.set(id, { kind: "shuttle", terms: stableTerms(r), text: r.text, context, req });
      return { id, fields: r.fields, text: r.text };
    });
    return {
      state: Object.values(applied).every(Boolean) ? "ok" : "check_fields",
      applied,
      candidates,
      note: candidates.length ? "" : snap.text.slice(0, 1500),
    };
  }

  async function shuttleHistory() {
    const win = getWorker(false);
    if ((await openShuttle(win)) === "login_required") return { state: "login_required" };
    if (!(await clickText(win, "내역/취소"))) return { state: "menu_not_found", missing: "내역/취소" };
    await sleep(1500);
    const snap = await snapshot(win, "셔틀버스예약");
    const rows = rowsOf(snap);
    for (const [k, v] of selections) if (v.kind === "shuttle-cancel") selections.delete(k);
    return {
      state: "ok",
      rows: rows.map((r, i) => {
        const id = "c" + Date.now().toString(36) + i;
        selections.set(id, { kind: "shuttle-cancel", terms: stableTerms(r), text: r.text });
        return { id, fields: r.fields, text: r.text };
      }),
    };
  }

  /** reserve | waitlist | cancel, once, after a native confirmation. */
  async function shuttleAct({ id, action, reason }) {
    const sel = selections.get(id);
    if (!sel) return { state: "selection_expired" };
    const labels = { reserve: "예약신청", waitlist: "대기신청", cancel: "예약취소" };
    const button = labels[action];
    if (!button) throw new Error("잘못된 동작");
    if (action !== "cancel" && !norm(reason)) return { state: "reason_required" };
    const win = getWorker(true);
    // Re-read the official rows and find the exact same trip.
    if (action === "cancel") {
      await clickText(win, "내역/취소");
      await sleep(1500);
    } else {
      await openShuttle(win);
      await clickText(win, "예약");
      await fill(win, "출발지역", sel.req.origin);
      await fill(win, "예약일자", sel.req.date);
      for (const b of ["조회", "검색"]) if (await clickText(win, b)) break;
      await sleep(2000);
    }
    const now = rowsOf(await snapshot(win, "셔틀버스예약"));
    if (!now.some((r) => sel.terms.every((t) => r.text.includes(t))))
      return { state: "changed", note: "그 편이 목록에서 바뀌었거나 사라졌어요. 다시 검색해 주세요." };
    if (!(await clickRow(win, sel.terms))) return { state: "row_not_found" };
    if (action !== "cancel" && !(await fill(win, "사유", reason)))
      return { state: "check_fields", note: "사유 칸을 찾지 못했어요. 작업 창에서 직접 입력해 주세요." };
    const { response } = await dialog.showMessageBox(parentWindow() || win, {
      type: "question",
      buttons: ["그만두기", button],
      defaultId: 0,
      cancelId: 0,
      title: "셔틀 " + button,
      message: `이 셔틀을 ${button}할까요?`,
      detail: sel.text + (reason ? `\n사유: ${reason}` : "") + "\n\n학교 화면의 버튼을 한 번만 누릅니다.",
    });
    if (response !== 1) {
      selections.delete(id);
      return { state: "cancelled_by_user" };
    }
    selections.delete(id);
    if (!(await clickText(win, button))) return { state: "button_not_found", note: `'${button}' 버튼이 보이지 않아요.` };
    await sleep(2000);
    // Verify in the official history; never retry an uncertain write.
    await clickText(win, "내역/취소");
    await sleep(1500);
    const after = rowsOf(await snapshot(win, "셔틀버스예약"));
    const present = after.some((r) => sel.terms.every((t) => r.text.includes(t)));
    const done = action === "cancel" ? !present : present;
    return {
      state: done ? "completed" : "verify",
      note: done ? "" : "결과를 확인하지 못했어요. 다시 누르지 말고 작업 창의 내역을 직접 확인해 주세요.",
      history: after.map((r) => r.text),
    };
  }

  // ---- 공간대관 ----------------------------------------------------------
  async function spaceSearch(req) {
    const win = getWorker(false);
    await navigate(win, SPACE, 2500);
    if ((await waitLogin(win)) === "login_required") {
      win.show();
      return { state: "login_required" };
    }
    const filled = {};
    for (const key of ["date", "start", "end", "headcount", "building", "equipment"])
      if (req[key]) filled[key] = await fillAny(win, SPACE_FIELDS[key], req[key]);
    for (const b of ["조회", "검색"]) if (await clickText(win, b)) break;
    await sleep(2000);
    const snap = await snapshot(win);
    let rows = rowsOf(snap);
    if (req.headcount) {
      const need = Number(req.headcount);
      rows = rows.filter((r) => {
        const cap = Object.entries(r.fields).find(([k]) => /수용|정원|인원/.test(k));
        return !cap || !Number(cap[1].replace(/\D/g, "")) || Number(cap[1].replace(/\D/g, "")) >= need;
      });
    }
    for (const [k, v] of selections) if (v.kind === "space") selections.delete(k);
    return {
      state: "ok",
      filled,
      candidates: rows.slice(0, 20).map((r, i) => {
        const id = "p" + Date.now().toString(36) + i;
        selections.set(id, { kind: "space", terms: stableTerms(r), text: r.text });
        return { id, fields: r.fields, text: r.text };
      }),
      note: rows.length ? "" : snap.text.slice(0, 1500),
    };
  }

  /** Select the room and fill the form; the student presses 신청 themselves. */
  async function spacePrepare({ id, request }) {
    const sel = selections.get(id);
    if (!sel) return { state: "selection_expired" };
    const win = getWorker(true);
    if (!(await clickRow(win, sel.terms))) return { state: "row_not_found" };
    await sleep(1200);
    const filled = {};
    for (const [key, labels] of Object.entries(SPACE_FIELDS))
      if (request[key]) filled[key] = !!(await fillAny(win, labels, request[key]));
    return { state: "ready", filled };
  }

  // ---- 포털 주소표 --------------------------------------------------------
  let linkCache = null;
  async function resolveLinks(ses) {
    if (linkCache && Date.now() - linkCache.at < 864e5) return linkCache.map;
    const res = await ses.fetch(LINK_MAP, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: "",
    });
    const outer = await res.json();
    const info = JSON.parse(outer.linkInfo);
    const map = {};
    for (const [key, v] of Object.entries(info))
      if (v && typeof v.address === "string" && isSchoolUrl(v.address.replace("{locale}", "ko")))
        map[key] = v.address.replace("{locale}", "ko");
    linkCache = { at: Date.now(), map };
    return map;
  }

  function showWorker() {
    getWorker(true);
  }
  function dispose() {
    if (worker && !worker.isDestroyed()) {
      worker.__quitting = true;
      worker.destroy();
    }
  }

  return {
    read,
    learnusTasks,
    shuttleSearch,
    shuttleHistory,
    shuttleAct,
    spaceSearch,
    spacePrepare,
    resolveLinks,
    showWorker,
    dispose,
  };
}

module.exports = {
  createSchool,
  rowsOf,
  loginStateOf,
  filterShuttleRows,
  stableTerms,
  redact,
  loanLinkOf,
  MENU_ROUTES,
  LIBRARY_SEATS,
  LEARNUS_API,
  LEARNUS_EVENTS,
};
