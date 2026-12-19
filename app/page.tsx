"use client";
import { useEffect, useMemo, useState } from "react";
import { MotionConfig, motion } from "motion/react";
import {
  House,
  ChartPie,
  BookOpen,
  CalendarDays,
  Calculator,
  Search,
  Settings,
  ChevronsUpDown,
  Upload,
  Plus,
  PanelLeft,
  Sun,
  Moon,
  Bell,
  School,
  LogIn,
  ChevronRight,
  Menu,
  MessagesSquare,
  UserRound,
  Check,
  Megaphone,
  Coins,
  Link2,
  ListChecks,
  BriefcaseBusiness,
  LayoutGrid,
  NotebookPen,
} from "lucide-react";
import { Retro } from "@/components/Retro";
import { useWeeklyBriefing } from "@/lib/use-weekly-briefing";
import PhoneApp from "@/components/PhoneApp";
import PhoneWidget from "@/components/PhoneWidget";
import CalendarSync from "@/components/CalendarSync";
import { registerServiceWorker } from "@/lib/push";
import { Today, Notices, Mileage, ServiceGrid } from "@/components/Campus";
import { Graduation } from "@/components/Graduation";
import { Opportunities } from "@/components/Opportunities";
import { useWorkspace, type Workspace } from "@/lib/storage";
import {
  type Profile,
  type Result,
  type Data,
  displayParts,
} from "@/lib/types";
import { programFor } from "@/lib/schools";
import { ME, meLabel } from "@/lib/me";
import { useDesktopCaptures, useDesktopNavigate } from "@/lib/desktop";
import { useDesktopAlerts } from "@/lib/use-desktop-alerts";
import History from "@/components/History";
import Start from "@/components/Start";

import { Modal, Button, Logo } from "@/components/ui";
import { Attention, Requirements, Detail } from "@/components/Dashboard";
import Account from "@/components/Account";
import Courses from "@/components/Courses";
import Simulator from "@/components/Simulator";
import { SignIn } from "@/components/Credentials";
import { AccessProvider, accessFor, useAccess } from "@/lib/access-context";
import { Planner, Explore } from "@/components/Planner";
// Page numbers are stable (other screens call go(n)); the menu order and
// grouping live in `groups`.
const links = [
  "오늘",
  "졸업요건",
  "이수 과목",
  "수강·시간표",
  "학점 시뮬레이터",
  "과목 탐색",
  "공지·마감",
  "마일리지",
  "학교 서비스",
  "졸업 체크리스트",
  "장학·취업",
  "학기 회고",
];
const paths = [
  "home",
  "requirements",
  "courses",
  "planner",
  "gpa",
  "explore",
  "notices",
  "mileage",
  "services",
  "graduation",
  "opportunities",
  "retro",
];
const icons = [
  House,
  ChartPie,
  BookOpen,
  CalendarDays,
  Calculator,
  Search,
  Megaphone,
  Coins,
  Link2,
  ListChecks,
  BriefcaseBusiness,
  NotebookPen,
];
// Bottom tab bar on phones (and the home-screen app): page, short label.
const tabs: [number, string][] = [
  [0, "오늘"],
  [6, "공지"],
  [3, "시간표"],
  [1, "졸업"],
];
const groups: [string, number[]][] = [
  ["대학 생활", [0, 6, 10, 3, 7, 8]],
  ["학업 관리", [9, 1, 2, 4, 5, 11]],
];
function Advisor({ data }: { data: Data }) {
  const [q, set] = useState(""),
    [reply, answer] = useState(""),
    [busy, wait] = useState(false);
  const access = useAccess();
  const ask = async (v: string) => {
    set(v);
    wait(true);
    try {
      const r = await access.pro<{ answer: string }>({
        action: "advisor",
        data,
        question: v.slice(0, 300),
      });
      answer(r.answer);
    } catch (error) {
      answer(error instanceof Error ? error.message : "답하지 못했어요.");
    } finally {
      wait(false);
    }
  };
  return (
    <div className="stack">
      <p className="muted">이수 내역과 계획을 바탕으로 답합니다.</p>
      <div className="row wrap">
        {["다음 학기 추천", "재수강 후보", "학기별 부담", "전공필수 요건"].map(
          (x) => (
            <button
              key={x}
              className="btn"
              disabled={busy}
              onClick={() => ask(x)}
            >
              {x}
            </button>
          ),
        )}
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <input
          className="flex-1"
          aria-label="학업 질문"
          placeholder="궁금한 요건을 입력하세요"
          required
          value={q}
          maxLength={300}
          onChange={(e) => set(e.target.value)}
        />
        <Button disabled={busy}>{busy ? "확인 중…" : "질문"}</Button>
      </form>
      {reply && (
        <div className="hint" role="status">
          {reply}
        </div>
      )}
    </div>
  );
}
// Only what the owner can change: nickname and grade scale. School,
// department, 학번 and track are fixed in lib/me.ts.
function ProfileForm({
  initial,
  done,
}: {
  initial: Profile;
  done: (p: Profile) => void;
}) {
  const [p, set] = useState(initial);
  const program = programFor(p);
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        done({ ...p, nickname: p.nickname?.trim() || undefined });
      }}
    >
      <div className="hint">
        <b>{ME.school}</b>
        <br />
        {meLabel}
        {program && (
          <>
            <br />
            {program.college} · 총 {program.total}학점 · 전공 {program.major}학점
          </>
        )}
      </div>
      <label>
        닉네임 (선택)
        <input
          placeholder="비워 두면 학과와 학번으로 표시"
          maxLength={20}
          autoComplete="nickname"
          value={p.nickname ?? ""}
          onChange={(e) => set({ ...p, nickname: e.target.value })}
        />
      </label>
      <label>
        평점 체계
        <select
          value={p.scale}
          onChange={(e) => set({ ...p, scale: +e.target.value as 4.3 | 4.5 })}
        >
          <option value={4.3}>4.3</option>
          <option value={4.5}>4.5</option>
        </select>
      </label>
      {p.scale === 4.5 && <p className="hint">4.5 환산은 모의 계산입니다.</p>}
      <Button>저장</Button>
    </form>
  );
}
function Shell({ w }: { w: Workspace }) {
  const d = w.data,
    p = d.profile;
  const empty =
    !d.courses.length && !d.plans.some((plan) => plan.semesters.length);
  const [page, setPage] = useState(0),
    [modal, show] = useState(""),
    [detail, inspect] = useState<Result | null>(null),
    [collapsed, collapse] = useState(false),
    [dark, theme] = useState(false),
    [task, open] = useState(""),
    [archive, setArchive] = useState(false),
    [notice, notify] = useState<{ msg: string; previous?: Data } | null>(null);
  const close = () => show("");
  // Nickname, or department with the admission year on the status line.
  const [name, year] = displayParts(
    p,
    w.mode === "account" ? "내 계정" : "이 기기",
  );
  useEffect(() => {
    theme(document.documentElement.dataset.theme === "dark");
    function hash() {
      const where = location.hash.slice(1);
      setArchive(where === "explore/history");
      setPage(
        Math.max(
          0,
          paths.indexOf(where === "explore/history" ? "explore" : where),
        ),
      );
      // The school record is fixed, so /#start just lands on the dashboard.
      show(where === "login" ? "account" : "");
      if (where === "start" || where === "login") {
        // Keep the deep link available to a repeated mount effect.
        queueMicrotask(() => {
          if (location.hash === "#" + where)
            history.replaceState(null, "", "/");
        });
      }
    }
    hash();
    window.addEventListener("hashchange", hash);
    return () => window.removeEventListener("hashchange", hash);
  }, []);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(null), 6000);
      return () => clearTimeout(id);
    }
  }, [notice]);
  const go = (i: number, t = "") => {
    close();
    inspect(null);
    open(t);
    setPage(i);
    const path = paths[i];
    if (location.hash !== "#" + path) location.hash = path;
    window.scrollTo(0, 0);
  };
  // Desktop app: a page sent from a school window opens 학교 서비스.
  useDesktopCaptures(() => go(8));
  useDesktopAlerts();
  useWeeklyBriefing(d);
  useDesktopNavigate((page) => {
    if (page === "notices") return go(6);
    go(8);
    // Wait for 학교 서비스 to render, then bring the alert settings into view.
    setTimeout(() => document.getElementById("desk-alerts")?.scrollIntoView({ block: "start" }), 80);
  });
  const save = (value: Data, msg: string) => {
    if (w.save(value)) notify({ msg, previous: d });
    else notify({ msg: "저장하지 못했습니다. 계정 상태를 확인하세요." });
  };
  const toggle = () => {
    const next = dark ? "light" : "dark";
    theme(!dark);
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("gp.theme", next);
    } catch {}
  };
  const nav = (
    <>
      <nav aria-label="주 메뉴">
        {groups.map(([group, pages]) => (
          <div key={group} className="nav-section">
            <p className="nav-group">{group}</p>
            {pages.map((i) => {
              const Icon = icons[i];
              return (
                <button
                  key={links[i]}
                  aria-current={i === page ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon />
                  {links[i]}
                </button>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="aside-bottom">
        <button onClick={() => show("school")}>
          <School />
          내 정보
        </button>
        <button onClick={() => show("settings")}>
          <Settings />
          설정
        </button>
        <div className="profile">
          <button onClick={() => show("account")}>
            <span className="sr-only">계정 및 데이터</span>
            <span className="avatar">
              <UserRound size={18} />
            </span>
            <span className="truncate">
              {name}
              <small>{[year, w.status].filter(Boolean).join(" · ")}</small>
            </span>
            <ChevronsUpDown size={16} />
          </button>
        </div>
      </div>
    </>
  );
  const view = { data: d, save };
  const title = ["오늘 한눈에", ...links.slice(1)][page];
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <aside>
        <a href="/" aria-label="막학기 홈">
          <Logo />
        </a>
        {nav}
      </aside>
      <div className="workspace">
        <header className="split top">
          <div className="row">
            <button
              aria-label="사이드바 전환"
              className="icon-btn desktop"
              onClick={() => collapse(!collapsed)}
            >
              <PanelLeft />
            </button>
            <button
              aria-label="메뉴 열기"
              className="icon-btn mobile"
              onClick={() => show("menu")}
            >
              <Menu />
            </button>
            <span className="sep desktop" />
            <span className="desktop">{links[page]}</span>
            <a className="mobile" href="/">
              <Logo />
            </a>
          </div>
          <div className="row tools">
            <button className="muted" onClick={() => show("account")}>
              {w.status}
            </button>
            <span className="sep" />
            <button
              className="icon-btn"
              onClick={toggle}
              aria-label={dark ? "라이트 모드" : "다크 모드"}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button
              className="icon-btn bell"
              onClick={() => show("alerts")}
              aria-label="알림"
            >
              <Bell />
            </button>
          </div>
        </header>
        <main>
          {(w.unsaved || w.sync === "unavailable" || w.sync === "conflict") && (
            <button className="hint warning" onClick={() => show("account")}>
              {w.status} · 계정 확인
            </button>
          )}
          {page === 0 && empty && w.mode !== "account" ? (
            <Start
              profile={p}
              go={go}
              account={() => show("account")}
            />
          ) : (
            <>
              <div className="page-title split">
                <div>
                  <h1>{title}</h1>
                  {page === 0 && <p className="sub">{meLabel}</p>}
                </div>
                {page === 0 ? (
                  <div className="row actions">
                    <Button variant="outline" onClick={() => go(3)}>
                      <CalendarDays />
                      시간표
                    </Button>
                    <Button onClick={() => go(6)}>
                      <Megaphone />
                      공지·마감
                    </Button>
                  </div>
                ) : page === 1 ? (
                  <div className="row actions">
                    <Button variant="outline" onClick={() => go(2, "import")}>
                      <Upload />
                      성적표 가져오기
                    </Button>
                    <Button onClick={() => go(2, "add")}>
                      <Plus />
                      과목 추가
                    </Button>
                  </div>
                ) : (
                  [3, 4, 5].includes(page) && (
                    <Button variant="outline" onClick={() => show("advisor")}>
                      <MessagesSquare />
                      학업 상담
                    </Button>
                  )
                )}
              </div>
              <motion.div
                key={page}
                initial={{ opacity: 0.3, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16 }}
              >
                {page === 0 ? (
                  <Today data={d} go={go} />
                ) : page === 6 ? (
                  <>
                    <PhoneApp db={w.client} compact />
                    <Notices />
                  </>
                ) : page === 7 ? (
                  <Mileage data={d} />
                ) : page === 8 ? (
                  <ServiceGrid />
                ) : page === 9 ? (
                  <Graduation data={d} go={go} />
                ) : page === 10 ? (
                  <Opportunities data={d} />
                ) : page === 11 ? (
                  <Retro data={d} />
                ) : page === 1 ? (
                  <Requirements data={d} inspect={inspect} />
                ) : page === 2 ? (
                  <Courses
                    profile={p}
                    courses={d.courses}
                    save={(courses, msg) => save({ ...d, courses }, msg)}
                    scale={p.scale}
                    importOpen={task === "import"}
                    addOpen={task === "add"}
                    onClose={() => open("")}
                  />
                ) : page === 3 ? (
                  <>
                    <Planner {...view} go={go} startAI={task === "ai"} />
                    {w.client && (
                      <div className="panel mt-5">
                        <CalendarSync db={w.client} />
                      </div>
                    )}
                  </>
                ) : page === 4 ? (
                  <Simulator {...view} />
                ) : archive ? (
                  <History {...view} />
                ) : (
                  <Explore {...view} go={go} />
                )}
              </motion.div>
            </>
          )}
          {page === 2 && (
            <button className="btn mt-5" onClick={() => go(1)}>
              졸업요건 분석 보기
              <ChevronRight />
            </button>
          )}
        </main>
      </div>
      <nav className="tabbar mobile" aria-label="빠른 메뉴">
        {tabs.map(([i, label]) => {
          const Icon = icons[i];
          return (
            <button
              key={i}
              aria-current={i === page && !modal ? "page" : undefined}
              onClick={() => go(i)}
            >
              <Icon aria-hidden />
              {label}
            </button>
          );
        })}
        <button
          aria-current={modal === "menu" ? "page" : undefined}
          onClick={() => show("menu")}
        >
          <LayoutGrid aria-hidden />
          전체
        </button>
      </nav>
      {modal === "menu" && (
        <Modal title="막학기" close={close}>
          <div className="mobile-nav">{nav}</div>
        </Modal>
      )}
      {modal === "school" && (
        <Modal title="내 정보" close={close}>
          <ProfileForm
            initial={p}
            done={(profile) => {
              save({ ...d, profile }, "내 정보를 저장했습니다.");
              close();
            }}
          />
        </Modal>
      )}
      {modal === "settings" && (
        <Modal title="설정" close={close}>
          <div className="stack">
            <button className="split btn" onClick={toggle}>
              {dark ? "라이트" : "다크"} 모드로 변경 {dark ? <Sun /> : <Moon />}
            </button>
            <button className="btn" onClick={() => show("school")}>
              닉네임 및 평점 체계
            </button>
            <button className="btn" onClick={() => show("account")}>
              계정 · 백업 및 복원
            </button>
            {!window.yonseiDesktop && <PhoneApp db={w.client} />}
            {!window.yonseiDesktop && <PhoneWidget db={w.client} />}
            <CalendarSync db={w.client} />
          </div>
        </Modal>
      )}
      {modal === "account" && (
        <Modal title="계정 및 데이터" close={close}>
          <Account workspace={w} close={close} />
        </Modal>
      )}
      {modal === "alerts" && (
        <Modal title="학업 알림" close={close}>
          <Attention
            data={d}
            inspect={(r) => {
              close();
              inspect(r);
            }}
          />
        </Modal>
      )}
      {modal === "advisor" && (
        <Modal title="학업 상담" close={close}>
          <Advisor data={d} />
        </Modal>
      )}
      {detail && <Detail r={detail} close={() => inspect(null)} />}
      {notice && (
        <div className="toast row" role="status">
          <Check size={16} />
          {notice.msg}
          {notice.previous && (
            <button
              onClick={() => {
                if (w.save(notice.previous!))
                  notify({ msg: "변경을 취소했습니다." });
              }}
            >
              실행 취소
            </button>
          )}
        </div>
      )}
    </div>
  );
}
// The site has one owner. Signed out, only the sign-in form shows.
function SignInScreen({ w }: { w: Workspace }) {
  return (
    <main className="signin-screen">
      <div className="panel stack">
        <Logo />
        <p className="muted row">
          <LogIn size={16} />
          {typeof window !== "undefined" && window.yonseiDesktop
            ? "이 PC에서 처음 한 번만 로그인하면 웹의 기록을 이어받고, 다음부터는 묻지 않아요."
            : "로그인하면 동기화된 기록으로 바로 시작합니다."}
        </p>
        <SignIn w={w} />
      </div>
    </main>
  );
}
export default function App() {
  const w = useWorkspace();
  useEffect(registerServiceWorker, []);
  const access = useMemo(() => accessFor(w), [w]);
  return (
    <MotionConfig reducedMotion="user">
      {w.ready && w.cloud && w.mode !== "account" ? (
        <SignInScreen w={w} />
      ) : w.ready ? (
        <AccessProvider value={access}>
          <Shell key={w.scope} w={w} />
        </AccessProvider>
      ) : (
        <div className="skeleton" aria-label="불러오는 중">
          <div />
          <div />
          <div />
        </div>
      )}
    </MotionConfig>
  );
}
