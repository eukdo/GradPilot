"use client";
import { useEffect, useState } from "react";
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
  ChevronRight,
  Menu,
  MessagesSquare,
  UserRound,
  Check,
} from "lucide-react";
import { useWorkspace, type Workspace } from "@/lib/storage";
import {
  type Profile,
  type Result,
  type Data,
  displayParts,
} from "@/lib/types";
import { programs, programFor } from "@/lib/programs";
import History from "@/components/History";
import Start from "@/components/Start";
import { schools } from "@/lib/engine";

import { localAdvisor } from "@/lib/advisor";
import { Modal, Button, Logo } from "@/components/ui";
import {
  Dashboard,
  Attention,
  Requirements,
  Detail,
} from "@/components/Dashboard";
import Account from "@/components/Account";
import Courses from "@/components/Courses";
import Simulator from "@/components/Simulator";
import { BillingResultDialog, ProLocked, ProTag } from "@/components/Pro";
import { EntitlementProvider, useAccess, useEntitlement } from "@/lib/entitlement";
import { Planner, Explore } from "@/components/Planner";
const links = [
  "홈",
  "졸업요건",
  "이수 과목",
  "학기별 계획",
  "학점 시뮬레이터",
  "과목 탐색",
];
const paths = ["home", "requirements", "courses", "planner", "gpa", "explore"];
const icons = [House, ChartPie, BookOpen, CalendarDays, Calculator, Search];
function Advisor({ data }: { data: Data }) {
  const [q, set] = useState(""),
    [reply, answer] = useState("");
  const ask = async (v: string) => {
    set(v);
    answer(await localAdvisor.answer(data, v));
  };
  return (
    <div className="stack">
      <p className="muted">
        이수 내역과 계획을 바탕으로 답합니다.
      </p>
      <div className="row wrap">
        {["다음 학기 추천", "재수강 후보", "학기별 부담", "전공필수 요건"].map(
          (x) => (
            <button key={x} className="btn" onClick={() => ask(x)}>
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
          onChange={(e) => set(e.target.value)}
        />
        <Button>질문</Button>
      </form>
      {reply && (
        <div className="hint" role="status">
          {reply}
        </div>
      )}
    </div>
  );
}
const registeredYears = new Set(programs.map((x) => x.year));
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
  const choices = programs.filter((x) => x.year === p.year);
  const selected = programFor(p);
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
        대학교
        <select
          value={p.school}
          onChange={(e) =>
            set({
              ...p,
              school: e.target.value,
              department: "학과 미설정",
            })
          }
        >
          {schools.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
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
          {[
            "단일전공",
            "전공 미정",
            "단일전공 (NON-ABEEK)",
            "단일전공 (ABEEK)",
            "복수전공",
            "부전공",
          ].map((x) => (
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
        {start && " 이 기기에 저장합니다."}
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
    [newCourses, setNewCourses] = useState(false),
    [notice, notify] = useState<{ msg: string; previous?: Data } | null>(null);
  const close = () => show("");
  const access = useAccess();
  // Nickname, or department with the admission year on the status line.
  const [name, year] = displayParts(
    p,
    w.mode === "account" ? "내 계정" : "게스트",
  );
  useEffect(() => {
    theme(document.documentElement.dataset.theme === "dark");
    function hash() {
      const where = location.hash.slice(1);
      setArchive(where === "explore/history");
      setNewCourses(where === "explore/2027");
      setPage(
        Math.max(
          0,
          paths.indexOf(
            where === "explore/history" || where === "explore/2027"
              ? "explore"
              : where,
          ),
        ),
      );
      // "시작하기" links (/#start) only ask for school details when they are
      // still missing; a returning user just lands on the dashboard.
      const profileSet = p.department !== "학과 미설정";
      show(
        where === "start"
          ? empty && w.mode === "guest" && !w.hasGuest
            ? "onboard"
            : profileSet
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
        {links.map((name, i) => {
          const Icon = icons[i];
          return (
            <button
              key={name}
              aria-current={i === page ? "page" : undefined}
              onClick={() => go(i)}
            >
              <Icon />
              {name}
            </button>
          );
        })}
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
  const title = ["학업 대시보드", ...links.slice(1)][page];
  return (
    <div className={"shell " + (collapsed ? "collapsed" : "")}>
      <aside>
        <a href="/intro?about" aria-label="GradPilot 소개">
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
            <a className="mobile" href="/intro?about">
              <Logo />
            </a>
          </div>
          <div className="row tools">
            <button
              className={
                w.mode === "guest" && w.cloud && !w.unsaved
                  ? "btn primary gp-signin"
                  : "muted"
              }
              onClick={() => show("account")}
            >
              {w.mode === "guest" && w.cloud && !w.unsaved
                ? "로그인"
                : w.status}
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
          {w.fresh && w.hasGuest && w.sync === "synced" && (
            <button
              className="hint gp-transfer"
              onClick={() => show("account")}
            >
              이 기기에 게스트 기록이 있습니다. 내 계정으로 가져오기{" "}
              <ChevronRight size={16} />
            </button>
          )}
          {(w.unsaved || w.sync === "unavailable" || w.sync === "conflict") && (
            <button className="hint warning" onClick={() => show("account")}>
              {w.status} · 계정 확인
            </button>
          )}
          {page === 0 && empty ? (
            <Start
              profile={p}
              setup={() =>
                show(!w.hasGuest && w.mode === "guest" ? "onboard" : "school")
              }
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
                      {p.school.split(" ")[0]} <i /> {p.department} <i />{" "}
                      {p.department === "학과 미설정"
                        ? "학적 설정"
                        : p.year + "학번"}
                    </button>
                  )}
                </div>
                {page === 0 ? (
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
                  page !== 2 && (
                    <Button
                      variant="outline"
                      onClick={() =>
                        access.can("advisor") ? show("advisor") : access.upsell()
                      }
                    >
                      <MessagesSquare />
                      학업 상담
                      {!access.can("advisor") && <ProTag />}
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
                  <Dashboard data={d} go={go} inspect={inspect} />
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
                  access.can("simulation") ? (
                    <Simulator {...view} />
                  ) : (
                    <ProLocked feature="simulation" />
                  )
                ) : archive ? (
                  <History {...view} />
                ) : (
                  <Explore
                    key={String(newCourses)}
                    {...view}
                    go={go}
                    upcomingOnly={newCourses}
                  />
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
        <Modal title="GradPilot" close={close}>
          <div className="mobile-nav">{nav}</div>
        </Modal>
      )}
      {(modal === "school" || modal === "onboard") && (
        <Modal
          title={
            modal === "school" ? "학교 및 학과 정보" : "내 정보로 시작하기"
          }
          close={close}
        >
          <ProfileForm
            start={modal === "onboard"}
            initial={p}
            done={(profile) => {
              if (modal === "onboard") {
                location.hash = "courses";
                save({ ...d, profile }, "학적 정보를 저장했습니다.");
              } else save({ ...d, profile }, "학적 정보를 저장했습니다.");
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
              계정 관리 · 백업 및 복원
            </button>
            <a className="btn" href="/intro?about">
              GradPilot 소개
            </a>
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
export default function App() {
  const w = useWorkspace();
  const entitlement = useEntitlement(w);
  return (
    <MotionConfig reducedMotion="user">
      {w.ready ? (
        <EntitlementProvider value={entitlement}>
          <Shell key={w.scope} w={w} />
          {entitlement.result && <BillingResultDialog e={entitlement} />}
          {entitlement.message && (
            // Lives outside Shell so a workspace reload cannot hide it.
            <div className="toast row" role="status">
              {entitlement.message}
              <button onClick={entitlement.dismiss}>닫기</button>
            </div>
          )}
        </EntitlementProvider>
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
