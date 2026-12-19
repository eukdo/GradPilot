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
} from "lucide-react";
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
import { defaultSchool, schoolLabel, schoolOf } from "@/lib/schools";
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
];
const groups: [string, number[]][] = [
  ["대학 생활", [0, 6, 10, 3, 7, 8]],
  ["학업 관리", [9, 1, 2, 4, 5]],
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
// Newest first: next year (early admits) back 15 years, plus any saved year outside that range.
function admissionYears(current: number) {
  const top = new Date().getFullYear() + 1;
  const years = Array.from({ length: 16 }, (_, i) => top - i);
  if (current && !years.includes(current)) years.push(current);
  return years.sort((a, b) => b - a);
}
function ProfileForm({
  initial,
  done,
  start,
}: {
  initial: Profile;
  done: (p: Profile) => void;
  start: boolean;
}) {
  const [p, set] = useState(initial);
  // 학교 → 입학년도 → 학과 순서로 고른다. 등록되지 않은 학교면 학과는 직접 입력한다.
  const school = schoolOf(p);
  const registeredYears = new Set(school?.programs.map((x) => x.year));
  const choices = school?.programs.filter((x) => x.year === p.year) ?? [];
  const selected = school?.programFor(p);
  const colleges = [...new Set(choices.map((x) => x.college))];
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        done({
          ...p,
          department: p.department.trim() || "학과 미설정",
          nickname: p.nickname?.trim() || undefined,
        });
      }}
    >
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
        입학년도
        <select
          required
          value={p.year || ""}
          onChange={(e) => set({ ...p, year: +e.target.value })}
        >
          <option value="" disabled>
            입학년도 선택
          </option>
          {admissionYears(p.year).map((y) => (
            <option key={y} value={y}>
              {y}년{registeredYears.has(y) ? " · 졸업 기준 등록" : ""}
            </option>
          ))}
        </select>
      </label>
      {choices.length > 0 && (
        <label>
          학과 목록
          <select
            value={
              choices.some((x) => x.department === p.department)
                ? p.department
                : ""
            }
            onChange={(e) =>
              set({
                ...p,
                department: e.target.value,
                track:
                  p.track === "전공 미정" || p.track.includes("ABEEK")
                    ? "단일전공"
                    : p.track,
              })
            }
          >
            <option value="">
              단과대학별로 선택 · {choices.length}개 과정
            </option>
            {colleges.map((college) => (
              <optgroup key={college} label={college}>
                {choices
                  .filter((x) => x.college === college)
                  .map((x) => (
                    <option key={x.department}>{x.department}</option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
      )}
      <label>
        학과 및 전공
        <input
          list="departments"
          placeholder="학과명 직접 입력"
          maxLength={80}
          value={p.department === "학과 미설정" ? "" : p.department}
          onChange={(e) => set({ ...p, department: e.target.value })}
        />
        <datalist id="departments">
          {choices
            .map((x) => x.department)
            .map((name) => (
              <option key={name} value={name} />
            ))}
        </datalist>
      </label>
      <label>
        전공 유형
        <select
          value={p.track}
          onChange={(e) => set({ ...p, track: e.target.value })}
        >
          {(school ?? defaultSchool).tracks.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-4">
        <label>
          입학 구분
          <select
            value={p.transfer || 0}
            onChange={(e) =>
              set({ ...p, transfer: +e.target.value || undefined })
            }
          >
            <option value={0}>신입학</option>
            <option value={2}>2학년 편입</option>
            <option value={3}>3학년 편입</option>
          </select>
        </label>
        <label>
          평점 만점
          <select
            value={p.scale}
            onChange={(e) =>
              set({ ...p, scale: +e.target.value as Profile["scale"] })
            }
          >
            <option>4.3</option>
            <option>4.5</option>
          </select>
        </label>
      </div>
      <p className="hint">
        {selected ? (
          <>
            {selected.college} · {p.year}학번 · 총 {selected.total}학점
            {selected.major > 0 &&
              " · " +
                (p.track === "복수전공"
                  ? "제1전공 " + selected.double
                  : "전공 " + selected.major) +
                "학점"}
            <br />
            AI 수강 설계를 이용할 수 있습니다.{" "}
            {p.track === "복수전공"
              ? "제2전공과 중복 인정은 따로 확인하세요."
              : selected.note ||
                "지정 과목과 졸업시험 등은 학과별로 확인하세요."}
          </>
        ) : choices.length ? (
          "단일전공 기준은 학과 목록에서 선택하세요. 기준이 없으면 성적 관리와 수동 계획만 쓸 수 있습니다."
        ) : (
          "졸업 기준은 2022~2026학번만 제공합니다. 다른 학번은 성적 관리와 수동 계획을 쓸 수 있습니다."
        )}{" "}
        {p.scale === 4.5 && "4.5 환산은 모의 계산입니다."}
      </p>
      <Button>{start ? "이수 내역 등록하기" : "변경사항 저장"}</Button>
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
      // "시작하기" links (/#start) only ask for school details when they are
      // still missing; a returning user just lands on the dashboard.
      const profileSet = p.department !== "학과 미설정";
      show(
        where === "start"
          ? profileSet
            ? ""
            : "school"
          : where === "login"
            ? "account"
            : "",
      );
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
          학교 및 학과 정보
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
  const title = ["오늘의 연세", ...links.slice(1)][page];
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
              setup={() => show("school")}
              go={go}
              account={() => show("account")}
            />
          ) : (
            <>
              <div className="page-title split">
                <div>
                  <h1>{title}</h1>
                  {page === 0 && (
                    <button className="sub" onClick={() => show("school")}>
                      {schoolLabel(p)} <i /> {p.department} <i />{" "}
                      {p.department === "학과 미설정"
                        ? "학적 설정"
                        : p.year + "학번"}
                    </button>
                  )}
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
                  <Notices />
                ) : page === 7 ? (
                  <Mileage data={d} />
                ) : page === 8 ? (
                  <ServiceGrid />
                ) : page === 9 ? (
                  <Graduation data={d} go={go} />
                ) : page === 10 ? (
                  <Opportunities data={d} />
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
                  <Planner {...view} go={go} startAI={task === "ai"} />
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
      {modal === "menu" && (
        <Modal title="막학기" close={close}>
          <div className="mobile-nav">{nav}</div>
        </Modal>
      )}
      {modal === "school" && (
        <Modal title="학교 및 학과 정보" close={close}>
          <ProfileForm
            start={empty}
            initial={p}
            done={(profile) => {
              if (empty) location.hash = "courses";
              save({ ...d, profile }, "학적 정보를 저장했습니다.");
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
              학적 및 평점 체계
            </button>
            <button className="btn" onClick={() => show("account")}>
              계정 · 백업 및 복원
            </button>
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
          로그인하면 동기화된 기록으로 바로 시작합니다.
        </p>
        <SignIn w={w} />
      </div>
    </main>
  );
}
export default function App() {
  const w = useWorkspace();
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
