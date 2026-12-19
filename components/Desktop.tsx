"use client";
// School tasks that need the student's own login. They run only in the
// 막학기 desktop app, where school sites open in app windows that share one
// Yonsei login. Writes (셔틀 예약·취소) happen once, after a confirmation
// dialog that names the exact trip; 공간대관 and 증명서 are submitted by the
// student on the school's own screen.
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import {
  Bus,
  ClipboardCheck,
  Copy,
  DoorOpen,
  ExternalLink,
  FileText,
  Library as LibraryIcon,
  LogIn,
  LogOut,
  MonitorDown,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Sunrise,
  Trash2,
} from "lucide-react";
import {
  desktop,
  useCapture,
  useIsDesktop,
  type BriefingRoute,
  type SchoolRow,
  type SchoolSection,
  type SchoolStatus,
  type SearchResult,
} from "@/lib/desktop";
import {
  correctionDraft,
  readAttendance,
  STATUSES,
  type AttendanceRow,
} from "@/lib/attendance";
import { findServices, PORTAL, PORTAL_SERVICES } from "@/lib/yonsei-services";
import { useNotices } from "@/lib/use-notices";
import { CERT_TYPES, readLog, writeLog, type CertEntry, type CertKind } from "@/lib/cert-log";
import { uid } from "@/lib/types";
import { daysUntil, seoulToday, upcoming } from "@/lib/notices";
import { dueText, leftText, normalizeTasks, openTasks, saveLearnUs } from "@/lib/learnus";
import { dLabel } from "@/lib/deadline-alerts";
import { dueLabel, readLoans, readSeatRooms, saveLoans } from "@/lib/library";
import { DeadlineAlerts } from "./DeadlineAlerts";
import "./desktop.css";

const TABS = [
  ["brief", "오늘 브리핑", Sunrise],
  ["shuttle", "셔틀", Bus],
  ["library", "도서관", LibraryIcon],
  ["space", "공간대관", DoorOpen],
  ["attendance", "출결", ClipboardCheck],
  ["certificate", "증명서", FileText],
] as const;
type Tab = (typeof TABS)[number][0];

/** Service finder: works on the website too (opens links in a new tab). */
export function ServiceFinder() {
  const [q, setQ] = useState("");
  const [links, setLinks] = useState<Record<string, string>>({});
  const isDesktop = useIsDesktop();
  useEffect(() => {
    if (isDesktop)
      desktop()
        ?.links?.()
        .then(setLinks)
        .catch(() => {});
  }, [isDesktop]);
  const found = useMemo(() => (q.trim() ? findServices(q) : []), [q]);
  const open = (url: string, label: string) => {
    const d = desktop();
    if (d) d.open(url, label);
    else window.open(url, "_blank", "noopener");
  };
  return (
    <section className="panel desk-finder">
      <h2 className="service-head">학교 메뉴 찾기</h2>
      <label className="search-field">
        <Search size={16} />
        <input
          placeholder="하고 싶은 일을 적어 보세요 (예: 학생증 재발급, 성적증명서)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {q.trim() && (
        <div className="desk-found">
          {found.length ? (
            found.slice(0, 4).map((s) => {
              const url = links[s.key] || s.url || PORTAL;
              return (
                <button key={s.key} className="desk-task" onClick={() => open(url, s.label)}>
                  <ExternalLink size={18} />
                  <span>
                    <b>{s.label}</b>
                    <small>
                      {links[s.key] || s.url
                        ? s.aliases.slice(0, 4).join(" · ")
                        : "포털에서 이 메뉴를 찾아 들어가세요"}
                    </small>
                  </span>
                </button>
              );
            })
          ) : (
            <p className="muted small">
              맞는 메뉴를 찾지 못했어요. 포털 검색을 써 보세요. 목록:{" "}
              {PORTAL_SERVICES.map((s) => s.label).join(", ")}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export function DesktopTools() {
  const isDesktop = useIsDesktop();
  const [tab, setTab] = useState<Tab>("brief");
  const [capture] = useCapture();
  useEffect(() => {
    if (capture) setTab("attendance");
  }, [capture]);
  if (!isDesktop)
    return (
      <div className="panel desk-hint">
        <MonitorDown size={20} />
        <div>
          <b>데스크톱 앱에서 더 많은 기능을 쓸 수 있어요</b>
          <p className="muted small">
            막학기 데스크톱 앱에서는 포털에 한 번 로그인하면 오늘 브리핑, 셔틀
            검색·예약, 도서관 좌석·대출 현황, 공간대관 신청서 채우기, 전자출결 정리, 증명서 저장이 켜져요.
          </p>
        </div>
      </div>
    );
  return (
    <div className="stack">
      <Connection />
      <DeadlineAlerts />
      <div className="tabs desk-tabs" role="tablist">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      {tab === "brief" ? (
        <Briefing />
      ) : tab === "shuttle" ? (
        <Shuttle />
      ) : tab === "library" ? (
        <Library />
      ) : tab === "space" ? (
        <Space />
      ) : tab === "attendance" ? (
        <Attendance />
      ) : (
        <Certificate />
      )}
    </div>
  );
}

function Connection() {
  const [status, setStatus] = useState<SchoolStatus | null>(null);
  const [auto, setAuto] = useState<boolean | null>(null);
  const refresh = useCallback(async () => {
    const d = desktop();
    if (d) setStatus(await d.status());
  }, []);
  useEffect(() => {
    refresh();
    desktop()?.autoStart?.().then(setAuto);
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  return (
    <section className="panel desk-connect">
      <div>
        <h2 className="service-head">포털 연결</h2>
        <p className="muted small">
          {status?.hasLogin
            ? "학교 로그인이 이 앱에 남아 있어요. 학교가 세션을 끝내면 작업 창이 열리니 다시 로그인하세요."
            : "포털 창의 학교 로그인 화면에서 직접 로그인하세요. 비밀번호는 막학기가 받지 않아요."}
        </p>
        <p className="muted small">
          창을 닫아도 앱은 트레이에 남아 로그인을 유지하고, 새 장학·수강·졸업 공지와
          다가오는 마감을 알려 드려요.
        </p>
      </div>
      <div className="row wrap">
        <span className={"desk-dot" + (status?.hasLogin ? " on" : "")}>
          {status?.hasLogin ? "연결됨" : "로그인 전"}
        </span>
        <button className="btn primary" onClick={() => desktop()?.open("portal")}>
          <LogIn /> 포털 열기
        </button>
        <button className="btn" onClick={() => desktop()?.showWorker?.()}>
          작업 창 보기
        </button>
        {status?.hasLogin && (
          <button
            className="btn"
            onClick={async () => setStatus((await desktop()?.signOut()) ?? null)}
          >
            <LogOut /> 학교 로그인 지우기
          </button>
        )}
        {auto !== null && (
          <label className="row small desk-check">
            <input
              type="checkbox"
              checked={auto}
              onChange={async (e) =>
                setAuto((await desktop()?.autoStart?.(e.target.checked)) ?? false)
              }
            />
            PC 켤 때 실행
          </label>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- briefing
const SECTIONS: [BriefingRoute, string][] = [
  ["classes", "수강신청내역"],
  ["learnus", "LearnUs 마감"],
  ["attendance", "전자출결"],
  ["scholarships", "학생장학신청"],
  ["mileage", "마일리지신청내역"],
  ["graduation", "학점취득현황"],
  ["graduation_audit", "졸업예비사정"],
];

function stateText(s: SchoolSection) {
  if (s.state === "login_required") return "로그인이 필요해요. 작업 창에서 로그인한 뒤 다시 읽어 주세요.";
  if (s.state === "menu_not_found") return `학교 화면에서 '${s.missing}' 메뉴를 찾지 못했어요. 메뉴 이름이 바뀌었을 수 있어요.`;
  if (s.state === "error") return s.text || "읽지 못했어요.";
  return "";
}

function Rows({ rows, limit = 8 }: { rows: SchoolRow[]; limit?: number }) {
  if (!rows.length) return <p className="muted small">표시된 항목이 없어요.</p>;
  const keys = Object.keys(rows[0].fields).slice(0, 7);
  return (
    <div className="desk-table">
      <table>
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>{k}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, limit).map((r, i) => (
            <tr key={r.id ?? i}>
              {keys.map((k) => (
                <td key={k}>{r.fields[k]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > limit && <p className="muted small">외 {rows.length - limit}개</p>}
    </div>
  );
}

function Briefing() {
  const [data, setData] = useState<Partial<Record<BriefingRoute, SchoolSection>>>({});
  const [busy, setBusy] = useState<BriefingRoute | "">("");
  const { notices } = useNotices();
  const scholarNotices = notices.filter((n) => n.topics.includes("장학")).slice(0, 6);
  const soon = upcoming(notices, seoulToday(), 14).slice(0, 5);

  const run = async (routes: BriefingRoute[]) => {
    const d = desktop();
    if (!d?.read) return;
    for (const r of routes) {
      setBusy(r);
      try {
        const res = await d.read(r);
        if (r === "learnus" && res.state === "ok" && Array.isArray(res.events)) saveLearnUs(res.events);
        setData((old) => ({ ...old, [r]: res }));
        if (res.state === "login_required") break;
      } catch (e) {
        setData((old) => ({ ...old, [r]: { state: "error", text: String(e) } }));
      }
    }
    setBusy("");
  };

  return (
    <section className="panel stack">
      <div className="split wrap">
        <div>
          <h2 className="service-head">오늘의 학교 브리핑</h2>
          <p className="muted small">
            학교 화면을 읽기만 해요. 가져온 내용은 이 창에만 있고 저장·동기화되지 않아요.
          </p>
        </div>
        <button
          className="btn primary"
          disabled={!!busy}
          onClick={() => run(SECTIONS.map(([r]) => r))}
        >
          <RefreshCw /> {busy ? "읽는 중…" : "전부 읽어 오기"}
        </button>
      </div>
      {SECTIONS.map(([route, label]) => {
        const s = data[route];
        return (
          <div key={route} className="desk-brief">
            <div className="split">
              <b>{label}</b>
              <button className="btn" disabled={!!busy} onClick={() => run([route])}>
                {busy === route ? "읽는 중…" : s ? "다시 읽기" : "읽기"}
              </button>
            </div>
            {!s ? null : stateText(s) ? (
              <p className="muted small">{stateText(s)}</p>
            ) : route === "learnus" ? (
              <LearnUs s={s} />
            ) : route === "attendance" ? (
              <AttendanceRows rows={s.rows ?? []} />
            ) : (
              <Rows rows={s.rows ?? []} />
            )}
            {route === "scholarships" && scholarNotices.length > 0 && (
              <div className="desk-sub">
                <small className="muted">최근 장학 공지</small>
                <ul className="desk-list">
                  {scholarNotices.map((n) => (
                    <li key={n.id}>
                      <a href={n.url} target="_blank" rel="noreferrer">
                        {n.title}
                      </a>{" "}
                      <span className="muted small">{n.published.slice(5, 10)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      })}
      {soon.length > 0 && (
        <div className="desk-brief">
          <b>2주 안 공지 마감</b>
          <ul className="desk-list">
            {soon.map((u) => (
              <li key={u.notice.id}>
                <span className="desk-count">{u.date.slice(5)}</span>{" "}
                <a href={u.notice.url} target="_blank" rel="noreferrer">
                  {u.notice.title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function LearnUs({ s }: { s: SchoolSection }) {
  const tasks = openTasks(normalizeTasks(s.events ?? []), Date.now(), 60);
  const today = seoulToday();
  return (
    <div className="stack desk-gap">
      {tasks.length ? (
        <ul className="desk-deadlines">
          {tasks.slice(0, 12).map((t) => {
            const left = daysUntil(t.date, today);
            return (
              <li key={t.id}>
                <span className="desk-dday">{left === 0 ? leftText(t.due) : dLabel(left)}</span>
                <span className="desk-kind">{t.kind}</span>
                {t.url ? (
                  <button className="link grow" onClick={() => desktop()?.open(t.url!, t.name)}>
                    {t.name}
                  </button>
                ) : (
                  <span className="grow">{t.name}</span>
                )}
                <span className="muted small">
                  {t.course ? t.course + " · " : ""}
                  {dueText(t)}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted small">
          {s.events?.length ? "날짜를 읽지 못한 항목만 있어요. LearnUs에서 직접 확인해 주세요." : "남은 과제·퀴즈 마감이 없어요."}
        </p>
      )}
      <p className="small muted">
        {s.source === "page"
          ? "다가오는 일정 화면에서 읽었어요. 이미 낸 과제도 보일 수 있어요."
          : "아직 제출하지 않은 것만 보여요."}{" "}
        마감 알림과 트레이 목록에도 들어가요.
      </p>
      {!!s.courses?.length && (
        <p className="small muted">
          강의 {s.courses.length}개:{" "}
          {s.courses.slice(0, 8).map((c, i) => (
            <button key={c.url} className="link" onClick={() => desktop()?.open(c.url, c.name)}>
              {c.name}
              {i < Math.min(8, s.courses!.length) - 1 ? ", " : ""}
            </button>
          ))}
        </p>
      )}
    </div>
  );
}

function AttendanceRows({ rows }: { rows: SchoolRow[] }) {
  const header = Object.keys(rows[0]?.fields ?? {});
  const att = readAttendance({
    title: "",
    url: "",
    capturedAt: "",
    text: "",
    tables: rows.length ? [[header, ...rows.map((r) => Object.values(r.fields))]] : [],
  });
  if (!att.total) return <Rows rows={rows} />;
  return (
    <div className="desk-counts">
      {STATUSES.filter((s) => att.counts[s] > 0).map((s) => (
        <span key={s} className={"desk-count s-" + s}>
          {s} <b>{att.counts[s]}</b>
        </span>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- library
function Library() {
  const [seats, setSeats] = useState<SchoolSection | null>(null);
  const [loans, setLoans] = useState<SchoolSection | null>(null);
  const [busy, setBusy] = useState<"" | "seats" | "loans">("");
  const [auto, setAuto] = useState(false);
  const [readAt, setReadAt] = useState("");

  const read = useCallback(async (which: "seats" | "loans") => {
    const d = desktop();
    if (!d?.read) return;
    setBusy(which);
    try {
      const res = await d.read(which === "seats" ? "library_seats" : "library_loans");
      if (which === "seats") {
        setSeats(res);
        setReadAt(new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Seoul" }));
      } else {
        setLoans(res);
        if (res.state === "ok") saveLoans(readLoans(res.rows ?? [], seoulToday()));
      }
    } catch (e) {
      (which === "seats" ? setSeats : setLoans)({ state: "error", text: String(e) });
    }
    setBusy("");
  }, []);

  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => read("seats"), 60000);
    return () => clearInterval(id);
  }, [auto, read]);

  const rooms = seats?.state === "ok" ? readSeatRooms(seats.rows ?? [], seats.text) : [];
  const books = loans?.state === "ok" ? readLoans(loans.rows ?? [], seoulToday()) : [];

  return (
    <section className="panel stack">
      <div className="split wrap">
        <div>
          <h2 className="service-head">도서관 좌석·대출</h2>
          <p className="muted small">
            도서관 화면을 읽기만 해요. 좌석 배정·반납 연장은 도서관 창에서 직접 하세요.
            대출 목록은 반납 하루 전 알림을 위해 책 제목과 반납일만 이 PC에 남겨요.
          </p>
        </div>
        <button className="btn" onClick={() => desktop()?.open("library")}>
          <ExternalLink /> 도서관 열기
        </button>
      </div>

      <div className="desk-brief">
        <div className="split wrap">
          <b>열람실 좌석 {readAt && <span className="muted small">{readAt} 기준</span>}</b>
          <div className="row wrap">
            <label className="row small desk-check">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />
              1분마다 새로고침
            </label>
            <button className="btn" disabled={!!busy} onClick={() => read("seats")}>
              <RefreshCw /> {busy === "seats" ? "읽는 중…" : seats ? "다시 읽기" : "읽기"}
            </button>
            <button className="btn" onClick={() => desktop()?.open("librarySeats")}>
              좌석 배정 화면
            </button>
          </div>
        </div>
        {!seats ? null : stateText(seats) ? (
          <p className="muted small">{stateText(seats)}</p>
        ) : rooms.length ? (
          <ul className="lib-rooms">
            {rooms.map((r) => {
              const pct = Math.round((r.used / r.total) * 100);
              return (
                <li key={r.name} className={r.free === 0 ? "full" : pct >= 85 ? "busy" : ""}>
                  <div className="split">
                    <span>{r.name}</span>
                    <span>
                      <b>{r.free}</b>
                      <span className="muted small"> / {r.total}석 남음</span>
                    </span>
                  </div>
                  <div className="lib-bar" role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${r.name} 사용률`}>
                    <span style={{ width: pct + "%" }} />
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <>
            <p className="muted small">열람실 표를 알아보지 못했어요. 읽어 온 화면을 그대로 보여 드려요.</p>
            <Rows rows={seats.rows ?? []} limit={12} />
          </>
        )}
      </div>

      <div className="desk-brief">
        <div className="split wrap">
          <b>내 대출</b>
          <button className="btn" disabled={!!busy} onClick={() => read("loans")}>
            <RefreshCw /> {busy === "loans" ? "읽는 중…" : loans ? "다시 읽기" : "읽기"}
          </button>
        </div>
        {!loans ? null : stateText(loans) ? (
          <p className="muted small">{stateText(loans)}</p>
        ) : books.length ? (
          <ul className="desk-list">
            {books.map((b, i) => (
              <li key={i}>
                <span className={"desk-count" + (b.left !== null && b.left <= 1 ? " s-결석" : b.left !== null && b.left <= 3 ? " s-지각" : "")}>
                  {dueLabel(b.left)}
                </span>{" "}
                {b.title}{" "}
                <span className="muted small">
                  {b.due.slice(5).replace("-", "/")} 반납{b.renewals ? ` · 연장 ${b.renewals}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (loans.rows ?? []).length ? (
          <Rows rows={loans.rows ?? []} />
        ) : (
          <p className="muted small">빌린 책이 없어요.</p>
        )}
        {loans?.state === "ok" && loans.url && (
          <div className="row">
            <button className="btn" onClick={() => desktop()?.open(loans.url!, "대출현황")}>
              <ExternalLink /> 연장하러 가기
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------- shuttle
const today = () => seoulToday();

function Shuttle() {
  const [req, setReq] = useState({
    origin: "신촌",
    date: today(),
    after: "",
    before: "",
  });
  const [reason, setReason] = useState("수업");
  const [res, setRes] = useState<SearchResult | null>(null);
  const [hist, setHist] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const d = desktop();

  const wrap = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg("");
    try {
      await fn();
    } catch (e) {
      setMsg(String(e));
    }
    setBusy(false);
  };
  const search = () =>
    wrap(async () => setRes((await d?.shuttleSearch?.(req)) ?? null));
  const act = (id: string, action: "reserve" | "waitlist" | "cancel") =>
    wrap(async () => {
      const r = await d?.shuttleAct?.({ id, action, reason });
      if (!r) return;
      const text: Record<string, string> = {
        completed: action === "cancel" ? "취소됐어요. 학교 내역에서 확인했어요." : "신청됐어요. 학교 내역에서 확인했어요.",
        cancelled_by_user: "그만뒀어요.",
        changed: r.note || "",
        verify: r.note || "",
        reason_required: "사유를 적어 주세요.",
        selection_expired: "다시 검색해 주세요.",
      };
      setMsg(text[r.state] ?? r.note ?? r.state);
      if (r.state === "completed") setHist(null);
    });

  return (
    <section className="panel stack">
      <div>
        <h2 className="service-head">국제캠 셔틀</h2>
        <p className="muted small">
          학교 셔틀 화면에서 조건대로 조회해 후보를 보여 줘요. 예약·대기·취소는 확인 창에서
          한 번 더 확인한 뒤 학교 버튼을 한 번만 눌러요. 하루 왕복 1회, 출발 20분 전까지
          취소·변경 규칙은 학교 기준 그대로예요.
        </p>
      </div>
      <div className="row wrap desk-form">
        <label>
          출발
          <select value={req.origin} onChange={(e) => setReq({ ...req, origin: e.target.value })}>
            <option>신촌</option>
            <option>국제</option>
          </select>
        </label>
        <label>
          날짜
          <input type="date" value={req.date} onChange={(e) => setReq({ ...req, date: e.target.value })} />
        </label>
        <label>
          이후
          <input type="time" value={req.after} onChange={(e) => setReq({ ...req, after: e.target.value })} />
        </label>
        <label>
          이전
          <input type="time" value={req.before} onChange={(e) => setReq({ ...req, before: e.target.value })} />
        </label>
        <label>
          사유
          <input value={reason} maxLength={40} onChange={(e) => setReason(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy} onClick={search}>
          <Search /> {busy ? "조회 중…" : "조회"}
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() => wrap(async () => setHist((await d?.shuttleHistory?.()) ?? null))}
        >
          내 예약 내역
        </button>
      </div>
      {msg && <p className="hint">{msg}</p>}
      {res && res.state === "login_required" && (
        <p className="hint">작업 창에서 로그인한 뒤 다시 조회해 주세요.</p>
      )}
      {res?.state === "check_fields" && (
        <p className="hint">
          학교 화면에서 출발지역이나 날짜 칸을 채우지 못했어요. 작업 창에서 직접 고른 뒤
          다시 조회해 주세요.
        </p>
      )}
      {res?.candidates && (
        <CandidateList
          rows={res.candidates}
          empty="조건에 맞는 편이 없어요. 작업 창에서 학교 화면을 직접 확인해 보세요."
          actions={(r) => (
            <>
              <button className="btn primary" disabled={busy} onClick={() => act(r.id!, "reserve")}>
                예약
              </button>
              <button className="btn" disabled={busy} onClick={() => act(r.id!, "waitlist")}>
                대기
              </button>
            </>
          )}
        />
      )}
      {hist?.rows && (
        <>
          <b className="small">내 예약 내역</b>
          <CandidateList
            rows={hist.rows}
            empty="예약 내역이 없어요."
            actions={(r) => (
              <button className="btn" disabled={busy} onClick={() => act(r.id!, "cancel")}>
                취소
              </button>
            )}
          />
        </>
      )}
    </section>
  );
}

function CandidateList({
  rows,
  actions,
  empty,
}: {
  rows: SchoolRow[];
  actions: (r: SchoolRow) => ReactNode;
  empty: string;
}) {
  if (!rows.length) return <p className="muted small">{empty}</p>;
  return (
    <ul className="desk-flagged">
      {rows.map((r) => (
        <li key={r.id}>
          <span className="desk-row">{r.text}</span>
          <span className="row">{actions(r)}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- space
function Space() {
  const [req, setReq] = useState<Record<string, string>>({
    date: today(),
    start: "18:00",
    end: "20:00",
    headcount: "4",
    building: "",
    purpose: "스터디",
    contact: "",
  });
  const [res, setRes] = useState<SearchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const d = desktop();
  const set = (k: string) => (e: ChangeEvent<HTMLInputElement>) =>
    setReq({ ...req, [k]: e.target.value });
  const ruleWarnings = spaceRuleWarnings(req);

  return (
    <section className="panel stack">
      <div>
        <h2 className="service-head">공간대관</h2>
        <p className="muted small">
          조건으로 학교 공간 목록을 조회하고, 고른 공간의 신청서를 미리 채워 둬요. 마지막
          신청 버튼과 요금·승인은 학교 화면에서 직접 확인하세요. 공간대관은 처음 한 번
          따로 로그인해요.
        </p>
      </div>
      <div className="row wrap desk-form">
        <label>
          날짜
          <input type="date" value={req.date} onChange={set("date")} />
        </label>
        <label>
          시작
          <input type="time" step={600} value={req.start} onChange={set("start")} />
        </label>
        <label>
          종료
          <input type="time" step={600} value={req.end} onChange={set("end")} />
        </label>
        <label>
          인원
          <input type="number" min={1} value={req.headcount} onChange={set("headcount")} />
        </label>
        <label>
          건물
          <input placeholder="예: 공학관" value={req.building} onChange={set("building")} />
        </label>
        <label>
          목적
          <input value={req.purpose} onChange={set("purpose")} />
        </label>
        <label>
          연락처
          <input placeholder="신청서에 들어갈 번호" value={req.contact} onChange={set("contact")} />
        </label>
        <button
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setMsg("");
            try {
              setRes((await d?.spaceSearch?.(req)) ?? null);
            } catch (e) {
              setMsg(String(e));
            }
            setBusy(false);
          }}
        >
          <Search /> {busy ? "조회 중…" : "조회"}
        </button>
      </div>
      {ruleWarnings.map((w) => (
        <p key={w} className="hint warning">
          {w}
        </p>
      ))}
      {msg && <p className="hint">{msg}</p>}
      {res?.state === "login_required" && (
        <p className="hint">작업 창에서 공간대관에 로그인한 뒤 다시 조회해 주세요.</p>
      )}
      {res?.candidates && (
        <CandidateList
          rows={res.candidates}
          empty="조건에 맞는 공간을 찾지 못했어요. 작업 창에서 직접 조회해 보세요."
          actions={(r) => (
            <button
              className="btn primary"
              disabled={busy}
              onClick={async () => {
                const out = await d?.spacePrepare?.({ id: r.id!, request: req });
                setMsg(
                  out?.state === "ready"
                    ? "작업 창에 신청서를 채워 뒀어요. 내용과 요금을 확인하고 신청 버튼은 직접 누르세요."
                    : "그 공간을 다시 찾지 못했어요. 다시 조회해 주세요.",
                );
              }}
            >
              신청서 채우기
            </button>
          )}
        />
      )}
    </section>
  );
}

/** Rules the school states for every booking (10-minute steps, end after start). */
export function spaceRuleWarnings(req: Record<string, string>) {
  const out: string[] = [];
  const m = (t: string) => {
    const x = /^(\d{2}):(\d{2})$/.exec(t || "");
    return x ? +x[1] * 60 + +x[2] : null;
  };
  const s = m(req.start);
  const e = m(req.end);
  if (s !== null && e !== null && e <= s) out.push("종료 시간이 시작 시간보다 늦어야 해요.");
  if ((s !== null && s % 10) || (e !== null && e % 10)) out.push("공간대관은 10분 단위로 신청해요.");
  if (req.date && req.date < seoulToday()) out.push("지난 날짜는 신청할 수 없어요.");
  return out;
}

// ---------------------------------------------------------------- attendance
function Attendance() {
  const [capture, setCapture] = useCapture();
  const [draft, setDraft] = useState<{ row: AttendanceRow; text: string } | null>(null);
  const [msg, setMsg] = useState("");
  const att = useMemo(() => (capture ? readAttendance(capture) : null), [capture]);

  const pull = async () => {
    const c = await desktop()?.capture();
    if (c) setCapture(c);
    setMsg(c ? "" : "먼저 학교 창을 열어 주세요.");
  };
  return (
    <section className="panel desk-capture">
      <div className="split wrap">
        <div>
          <h2 className="service-head">전자출결</h2>
          <p className="muted small">
            출결 상세 화면을 연 뒤 &apos;막학기로 가져오기&apos;(학교 창 메뉴)나 아래 버튼을 누르세요.
            출석 체크나 기록 변경은 하지 않아요.
          </p>
        </div>
        <div className="row wrap">
          <button className="btn primary" onClick={() => desktop()?.open("attendance")}>
            전자출결 열기
          </button>
          <button className="btn" onClick={pull}>
            <RefreshCw /> 마지막 학교 창 가져오기
          </button>
        </div>
      </div>
      {msg && <p className="muted small">{msg}</p>}
      {capture && (
        <>
          <p className="small">
            <b>{capture.title || "학교 화면"}</b>{" "}
            <span className="muted">
              {new Date(capture.capturedAt).toLocaleString("ko-KR")} · 표 {capture.tables.length}개
            </span>
          </p>
          {att && att.total > 0 ? (
            <>
              <div className="desk-counts">
                {STATUSES.filter((s) => att.counts[s] > 0).map((s) => (
                  <span key={s} className={"desk-count s-" + s}>
                    {s} <b>{att.counts[s]}</b>
                  </span>
                ))}
              </div>
              {att.flagged.length ? (
                <ul className="desk-flagged">
                  {att.flagged.map((r, i) => (
                    <li key={i}>
                      <span className={"desk-count s-" + r.status}>{r.status}</span>
                      <span className="desk-row">{r.cells.filter(Boolean).join(" · ")}</span>
                      <button className="btn" onClick={() => setDraft({ row: r, text: correctionDraft(r) })}>
                        <Copy /> 정정 문의 초안
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted small">결석·지각으로 표시된 기록이 없어요.</p>
              )}
            </>
          ) : (
            <p className="muted small">
              이 화면에서는 출결 상태가 적힌 표를 찾지 못했어요. 과목별 출결 상세 화면에서
              다시 가져와 보세요.
            </p>
          )}
          {draft && (
            <div className="desk-draft">
              <p className="small muted">
                실제로 출석했는데 다르게 기록된 수업에만 보내세요. 증빙(과제 제출 기록,
                출결 앱 오류 화면 등)을 함께 첨부하면 좋아요.
              </p>
              <textarea
                value={draft.text}
                onChange={(e) => setDraft({ ...draft, text: e.target.value })}
                rows={9}
              />
              <div className="row">
                <button className="btn primary" onClick={() => navigator.clipboard.writeText(draft.text)}>
                  <Copy /> 복사
                </button>
                <span className="muted small">괄호 부분을 채운 뒤 메일이나 LearnUs 메시지로 직접 보내세요.</span>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- certificate
function Certificate() {
  const [msg, setMsg] = useState("");
  const [log, setLog] = useState<CertEntry[]>([]);
  const [form, setForm] = useState<Omit<CertEntry, "id">>({
    date: seoulToday(),
    type: CERT_TYPES[0],
    lang: "국문",
    kind: "무료 출력",
    copies: 1,
    to: "",
  });
  useEffect(() => setLog(readLog()), []);
  const save = (next: CertEntry[]) => {
    writeLog(next);
    setLog(readLog());
  };
  return (
    <section className="panel stack">
      <h2 className="service-head">증명서 발급</h2>
      <div className="desk-certs">
        <div className="desk-cert">
          <b>무료 인터넷즉시발급 · 종이</b>
          <ol className="desk-steps small">
            <li>포털 → 인터넷증명서 → 인터넷즉시발급으로 들어가요.</li>
            <li>증명서 종류·언어를 고르고 학교 화면의 프린터 출력을 직접 눌러요.</li>
            <li>학교 출력 프로그램(ReportX) 창에서 프린터를 골라 바로 인쇄해요.</li>
          </ol>
          <div className="row wrap">
            <button className="btn primary" onClick={() => desktop()?.open("certificate", "인터넷증명서")}>
              <LogIn /> 무료 발급 열기
            </button>
            <button
              className="btn"
              onClick={async () => {
                const ok = await desktop()?.print?.();
                setMsg(ok ? "" : "먼저 증명서 화면을 학교 창에서 열어 주세요.");
              }}
            >
              <Printer /> 학교 창 인쇄
            </button>
          </div>
        </div>
        <div className="desk-cert">
          <b>전자증명서 · 제출용 PDF (유료)</b>
          <ol className="desk-steps small">
            <li>포털 → 인터넷증명서에서 전자증명서 발급 메뉴로 들어가요.</li>
            <li>결제 후 받은 PDF는 제출처가 원본 확인을 할 수 있어요.</li>
            <li>메일·온라인 제출이 필요하면 이쪽을 쓰세요.</li>
          </ol>
          <div className="row wrap">
            <button className="btn primary" onClick={() => desktop()?.open("certificate", "전자증명서")}>
              <FileText /> 전자증명서 열기
            </button>
          </div>
        </div>
      </div>
      {msg && <p className="muted small">{msg}</p>}

      <div className="desk-brief">
        <b>발급 기록</b>
        <p className="muted small">언제 어떤 증명서를 어디에 냈는지 메모해 두세요. 이 PC에만 저장돼요.</p>
        <form
          className="row wrap desk-form"
          onSubmit={(e) => {
            e.preventDefault();
            save([{ ...form, id: uid() }, ...log]);
            setForm({ ...form, to: "" });
          }}
        >
          <label>
            날짜
            <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <label>
            종류
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {CERT_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            언어
            <select value={form.lang} onChange={(e) => setForm({ ...form, lang: e.target.value as CertEntry["lang"] })}>
              <option>국문</option>
              <option>영문</option>
            </select>
          </label>
          <label>
            방식
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as CertKind })}>
              <option>무료 출력</option>
              <option>전자증명서</option>
            </select>
          </label>
          <label>
            부수
            <input type="number" min={1} max={20} value={form.copies} onChange={(e) => setForm({ ...form, copies: Math.max(1, +e.target.value || 1) })} />
          </label>
          <label className="desk-grow">
            제출처·메모
            <input placeholder="예: OO기업 서류전형" maxLength={60} value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} />
          </label>
          <button className="btn primary">
            <Plus /> 기록
          </button>
        </form>
        {log.length ? (
          <ul className="desk-flagged">
            {log.map((x) => (
              <li key={x.id}>
                <span className="desk-count">{x.date.slice(2).replace(/-/g, ".")}</span>
                <span className="desk-row">
                  {x.type} · {x.lang} · {x.kind} · {x.copies}부{x.to ? " · " + x.to : ""}
                </span>
                <button className="icon-btn" aria-label="기록 삭제" onClick={() => save(log.filter((y) => y.id !== x.id))}>
                  <Trash2 />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">아직 기록이 없어요.</p>
        )}
      </div>
    </section>
  );
}
