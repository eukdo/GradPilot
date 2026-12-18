"use client";
import { useAccess } from "@/lib/access-context";
import { LoginTag } from "./LoginTag";
import { useId, useState } from "react";
import { forProgram } from "@/lib/major-scope";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Download,
  GraduationCap,
  ListChecks,
  Plus,
} from "lucide-react";
import { type Data, type Result } from "@/lib/types";
import { gpa, evaluate } from "@/lib/engine";
import {
  activePlan,
  diagnosis,
  planCapacity,
  estimate,
  period,
  planned,
  sum,
  termGPAs,
  upcoming,
} from "@/lib/academic";
import { history } from "@/lib/history";
import { catalog } from "@/lib/catalog";
import { Bar, Head, Modal } from "./ui";
export const gradeText = (n: number) =>
  Number.isFinite(n) ? n.toFixed(2) : "–";
export function Trend({
  values,
  color,
  large = false,
}: {
  values: number[];
  color: string;
  large?: boolean;
}) {
  const id = useId();
  if (values.length < 2)
    return <small className="muted">학기별 기록 부족</small>;
  const min = Math.min(...values),
    range = Math.max(0.15, Math.max(...values) - min);
  const points = values.map((v, i) => [
    (i * 180) / (values.length - 1),
    37 - (30 * (v - min)) / range,
  ]);
  const line = points
    .map(([x, y], i) => {
      if (!i) return "M0 " + y;
      const [px, py] = points[i - 1],
        gap = (x - px) * 0.38;
      return (
        "C" +
        (px + gap) +
        " " +
        py +
        " " +
        (x - gap) +
        " " +
        y +
        " " +
        x +
        " " +
        y
      );
    })
    .join(" ");
  return (
    <svg
      className={"trend " + (large ? "large" : "")}
      viewBox="-3 0 186 48"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".17" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={line + " L180 48 H0 Z"} fill={"url(#" + id + ")"} />
      <path
        d={line}
        stroke={color}
        vectorEffect="non-scaling-stroke"
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="180" cy={points.at(-1)![1]} r="3" fill={color} />
    </svg>
  );
}
export function Overview({
  data: d,
  go,
}: {
  data: Data;
  go: (i: number) => void;
}) {
  const credits = evaluate(d.profile, d.courses).find((x) => x.id === "total");
  const total = credits?.verified ? credits.required : 0,
    n = credits?.current ?? 0;
  const pct = total
    ? Math.min(n < total ? 99 : 100, Math.round((100 * n) / total))
    : 0;
  const trend = termGPAs(d);
  return (
    <div className="panel overview">
      <button className="progress-block" onClick={() => go(1)}>
        <div className="credit-ring">
          <svg viewBox="0 0 120 120" aria-hidden>
            <circle
              cx="60"
              cy="60"
              r="53"
              strokeWidth="11"
              fill="none"
              stroke="var(--track)"
            />
            <circle
              cx="60"
              cy="60"
              r="53"
              stroke="var(--accent)"
              strokeWidth="11"
              fill="none"
              pathLength={100}
              strokeDasharray={Math.min(pct, 100) + " 100"}
              strokeLinecap="round"
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div>
            <b>{total ? pct + "%" : "–"}</b>
            <small>달성률</small>
          </div>
        </div>
        <div>
          <p>졸업 학점</p>
          <div className="metric">
            {n} <span>/ {total || "–"}학점</span>
          </div>
          <div className="remaining">
            {total ? (
              <>{Math.max(0, Math.round((total - n) * 10) / 10)}학점 남음</>
            ) : (
              "요건 확인 필요"
            )}
          </div>
        </div>
      </button>
      {[false, true].map((major, i) => (
        <button className="grade-block" key={i} onClick={() => go(4)}>
          <p>
            {major ? "전공" : "전체"} 평점 <ArrowUpRight size={15} />
          </p>
          <div className="metric">
            {trend.some((v) => !major || v.major != null)
              ? gradeText(
                  gpa(forProgram(d.profile, d.courses), d.profile.scale, major),
                )
              : "–"}{" "}
            <span>/ {d.profile.scale}</span>
          </div>
          <Trend
            values={trend.flatMap((v) =>
              major ? (v.major === null ? [] : [v.major]) : [v.all],
            )}
            color={major ? "var(--violet)" : "var(--accent)"}
          />
        </button>
      ))}
    </div>
  );
}
export function Detail({ r, close }: { r: Result; close: () => void }) {
  return (
    <Modal title={r.title} close={close}>
      <div className="stack">
        <div className="split">
          <b className="text-xl">
            {r.current} / {r.required || "–"}
            {r.unit}
          </b>
          <span>{r.status}</span>
        </div>
        {r.required > 0 && <Bar value={r.current} max={r.required} />}
        <p>{r.description}</p>
        {r.missing.length > 0 && (
          <div className="hint">
            남은 조건 ·{" "}
            {r.missing
              .map(
                (x) =>
                  catalog.find((c) => c.code === x)?.name ||
                  history[2026].records[x]?.[0] ||
                  x,
              )
              .join(", ")}
          </div>
        )}
        <h3>판정에 반영한 과목</h3>
        {!r.courses.length && <p className="muted">반영한 과목이 없습니다.</p>}
        {r.courses.map((c, i) => (
          <div className="split" key={i}>
            <span>
              {c.name} <small className="muted">{c.code}</small>
            </span>
            <span>
              {c.credits}학점 · {c.grade}
            </span>
          </div>
        ))}
        <small className="muted break-all">
          근거 · {r.source} · {r.verified ? "학점·이수 기준" : "확인 필요"}
        </small>
        {r.sources && (
          <div className="row wrap">
            {r.sources
              .slice(
                0,
                r.id === "review" || r.source.includes("대학요람") ? 3 : 2,
              )
              .map((url, i) => (
                <a
                  key={url}
                  className="btn"
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {i === 2 ? "학칙·규정" : i ? "교과과정표" : "졸업기준 일람표"}
                  <ArrowUpRight />
                </a>
              ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
export function Dashboard({
  data: d,
  go,
  inspect,
}: {
  data: Data;
  go: (n: number) => void;
  inspect: (r: Result) => void;
}) {
  const results = evaluate(d.profile, d.courses),
    plan = activePlan(d),
    next = upcoming(plan)[0];
  const rows = [
    "major",
    "required",
    "elective",
    "core",
    "liberal",
    "common",
    "upper",
  ]
    .map((id) => results.find((x) => x.id === id))
    .filter((x): x is Result => !!x && x.verified);
  const required = results.find((r) => r.id === "required" && r.verified);
  return (
    <div className="dashboard">
      <Overview data={d} go={go} />
      <div className="dash-grid">
        <section className="panel breakdown">
          <Head title="졸업요건 현황" action={() => go(1)} />
          <div className="progress-rows">
            {rows.map((r) => (
              <button
                key={r.id}
                className="progress-line"
                onClick={() => inspect(r)}
              >
                <span>{r.id === "upper" ? "상위 단위" : r.title}</span>
                <Bar
                  value={r.current}
                  max={r.required}
                  green={r.status === "충족"}
                />
                <span className="count">
                  {r.current} <span>/ {r.required}</span>
                </span>
                <span className="percent">
                  {r.status === "충족" ? (
                    <CheckCircle2 size={17} color="var(--success)" />
                  ) : (
                    Math.floor((r.current / r.required) * 100) + "%"
                  )}
                </span>
              </button>
            ))}
            {!rows.length && (
              <p className="muted">이 학적에 대해 검증된 기준이 없습니다.</p>
            )}
          </div>
          <button
            className="panel-foot split"
            onClick={() => (required ? inspect(required) : go(1))}
          >
            <span className="row">
              <ListChecks size={18} />
              남은 전공필수
            </span>
            <span className="row">
              <strong>
                {required
                  ? required.unit === "학점"
                    ? Math.max(0, required.required - required.current) + "학점"
                    : required.missing.length + "과목"
                  : "확인 필요"}
              </strong>
              <ChevronRight size={16} />
            </span>
          </button>
        </section>
        <section className="panel next">
          <Head title="다음 학기 계획" action={() => go(3)} />
          {next ? (
            <>
              <div className="split next-term">
                <span className="row">
                  <CalendarDays size={16} />
                  {period(next)}
                </span>
                <strong>{sum(next.courses)}학점</strong>
              </div>
              <div className="next-list">
                {next.courses.slice(0, 5).map((c) => (
                  <button
                    key={c.id}
                    className="split course-link"
                    onClick={() => go(3)}
                  >
                    <span className="row">
                      <i className={"dot " + c.category} />
                      {c.name}
                    </span>
                    <span>{c.credits}학점</span>
                  </button>
                ))}
                {!next.courses.length && (
                  <button onClick={() => go(5)} className="btn">
                    <Plus />
                    과목 탐색
                  </button>
                )}
                {next.courses.length > 5 && (
                  <button className="muted" onClick={() => go(3)}>
                    외 {next.courses.length - 5}과목
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="placeholder empty-state">
              <CalendarDays />
              <p>
                <b>아직 계획한 학기가 없어요</b>
                <span className="muted">
                  다음 학기 과목을 담으면 여기에 표시됩니다.
                </span>
              </p>
              <button className="btn" onClick={() => go(3)}>
                <Plus />
                학기 추가하기
              </button>
            </div>
          )}
          <button
            className="panel-foot split"
            title="계획상 총학점 도달 시점이며 졸업 확정이 아닙니다."
            onClick={() => go(3)}
          >
            <span className="row">
              <GraduationCap size={19} />
              총학점 도달 예상
            </span>
            <span className="row">
              <b>{estimate(d, plan)}</b>
              <ChevronRight size={16} />
            </span>
          </button>
        </section>
      </div>
      <Attention data={d} inspect={inspect} />
    </div>
  );
}
export function Attention({
  data,
  inspect,
}: {
  data: Data;
  inspect: (r: Result) => void;
}) {
  const items = evaluate(data.profile, data.courses).filter(
    (r) =>
      !["해당 없음", "충족"].includes(r.status) &&
      !["total", "core"].includes(r.id),
  );
  const priority = ["required", "upper", "areas"];
  const rows = [
    ...priority.flatMap((id) => items.filter((r) => r.id === id)),
    ...items.filter((r) => !priority.includes(r.id)),
  ];
  const [more, set] = useState(false);
  return (
    <section className="panel attention">
      <Head title="확인할 항목">
        {rows.length > 2 && (
          <button className="more" onClick={() => set(!more)}>
            {more ? "접기" : "모두 보기"}
            <ChevronRight size={15} />
          </button>
        )}
      </Head>
      {!rows.length && <p className="muted">추가로 확인할 항목이 없습니다.</p>}
      {rows.slice(0, more ? undefined : 2).map((r) => (
        <button
          className="split alert-line"
          key={r.id}
          onClick={() => inspect(r)}
        >
          <span className="row">
            <CircleAlert size={17} />
            {r.title}{" "}
            <span>
              {r.status === "확인 필요"
                ? "확인 필요"
                : r.missing.length
                  ? r.missing
                      .map(
                        (code) =>
                          catalog.find((c) => c.code === code)?.name ||
                          history[2026].records[code]?.[0] ||
                          code,
                      )
                      .join(", ")
                  : deficit(r)}
            </span>
          </span>
          <ChevronRight size={16} />
        </button>
      ))}
    </section>
  );
}
function deficit(r: Result) {
  const gap = Math.round((r.required - r.current) * 10) / 10;
  if (gap > 0) return gap + r.unit + " 부족";
  return r.missing.length ? "지정 과목 확인" : "세부 조건 확인";
}
function AuditSummary({
  results,
  plan,
  inspect,
}: {
  results: Result[];
  plan?: Data["plans"][number];
  inspect: (r: Result) => void;
}) {
  const [terms, setTerms] = useState<number>();
  const [expanded, toggle] = useState(false);
  const total = results.find((r) => r.id === "total");
  const count =
    terms ??
    (total
      ? Math.min(
          12,
          Math.max(1, Math.ceil((total.required - total.current) / 18)),
        )
      : 1);
  const check = diagnosis(results, count);
  if (!check)
    return (
      <div className="panel muted">
        학적 설정에서 입학년도와 학과를 선택하세요. 기준이 없으면 취득학점만
        표시합니다.
      </div>
    );
  const { remaining, pending, manual, average } = check;
  const space = plan && planCapacity(plan);
  const gap = space && Math.round((remaining - space.room) * 10) / 10;
  return (
    <section className="panel gp-diagnosis no-print" aria-label="졸업 진단">
      <div className="split wrap">
        <h2>졸업 진단</h2>
        <span className="muted">
          {plan ? "계획 및 이수 중 과목 통과 가정" : "현재 취득학점 기준"}
        </span>
      </div>
      {remaining > 0 ? (
        <div className="gp-load">
          <div>
            <span>더 필요한 총학점</span>
            <b>{remaining}학점</b>
          </div>
          <label>
            나눠 들을 학기 수
            <select
              value={count}
              onChange={(e) => setTerms(Number(e.target.value))}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}학기
                </option>
              ))}
            </select>
          </label>
          <div aria-live="polite">
            <span>학기당 필요 평균</span>
            <b>{average}학점</b>
          </div>
        </div>
      ) : (
        <strong className={pending.length ? "warning" : "ok"}>
          {pending.length
            ? "총학점은 채웠지만 충족하지 못한 세부 요건이 있습니다."
            : "총학점과 자동 판정 대상 요건을 채웠습니다."}
        </strong>
      )}
      {remaining > 0 && (
        <small className="muted">
          {terms === undefined && "학기당 18학점 기준 초기값입니다. "}실제 수강
          한도와 개설 여부를 확인하세요.
        </small>
      )}
      {space && space.terms > 0 && remaining > 0 && (
        <p>
          휴학을 제외한 계획 {space.terms}개 학기에 최대 {space.room}학점까지 더
          담을 수 있습니다.{" "}
          {!!gap && gap > 0 && (
            <b className="warning">모두 채워도 최소 {gap}학점이 부족합니다.</b>
          )}
        </p>
      )}
      {!!space?.overloaded.length && (
        <p className="warning">
          설정한 학점 한도 초과 · {space.overloaded.join(", ")}
        </p>
      )}
      {!!pending.length && (
        <div className="gp-checks">
          <div className="split wrap gp-pending">
            <strong>남은 세부 요건 {pending.length}개</strong>
            {pending.length > 3 && (
              <button
                aria-expanded={expanded}
                onClick={() => toggle(!expanded)}
              >
                {expanded
                  ? "접기"
                  : "나머지 " + (pending.length - 3) + "개 보기"}
              </button>
            )}
          </div>
          {pending.slice(0, expanded ? undefined : 3).map((r) => (
            <button key={r.id} onClick={() => inspect(r)}>
              {r.title} · {deficit(r)} <ChevronRight size={14} />
            </button>
          ))}
          <small className="gp-pending muted">
            한 과목이 여러 요건에 반영될 수 있어 부족 학점은 합산하지 않습니다.
          </small>
        </div>
      )}
      {!!manual.length && (
        <div className="gp-checks">
          <strong>별도 확인</strong>
          {manual.map((r) => (
            <button key={r.id} onClick={() => inspect(r)}>
              {r.title} <ChevronRight size={14} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
export function Requirements({
  data: d,
  inspect,
}: {
  data: Data;
  inspect: (r: Result) => void;
}) {
  const [project, set] = useState(false);
  const [busy, loading] = useState(false),
    [failed, error] = useState(false);
  const access = useAccess();
  async function download() {
    if (!access.can("report")) return access.signIn();
    loading(true);
    error(false);
    try {
      // The PDF is built on the server, which checks the sign-in itself.
      const file = await access.proFile({ action: "report", data: d, project });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "makhakgi-" + (project ? "plan" : "current") + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      error(true);
    } finally {
      loading(false);
    }
  }
  const results = evaluate(
    d.profile,
    d.courses,
    project ? planned(activePlan(d)) : undefined,
  );
  return (
    <div className="stack">
      <div className="split wrap">
        <div className="tabs">
          {["현재 이수", "계획 반영"].map((s, i) => (
            <button
              key={s}
              aria-pressed={project === !!i}
              onClick={() => set(!!i)}
            >
              {s}
            </button>
          ))}
        </div>
        <button className="btn no-print" disabled={busy} onClick={download}>
          <Download />
          {busy ? "생성 중…" : "PDF 다운로드"}
          {!access.can("report") && <LoginTag />}
        </button>
        {failed && (
          <button className="btn no-print" onClick={() => window.print()}>
            생성 실패 · 인쇄로 저장
          </button>
        )}
      </div>
      <p className="muted">
        {d.profile.year}학번 · {d.profile.track}{" "}
        {project && " · " + activePlan(d).name + " 및 이수 중 과목 포함"} · 최종
        졸업 판정은 학교에 확인하세요.
      </p>
      <AuditSummary
        results={results}
        plan={project ? activePlan(d) : undefined}
        inspect={inspect}
      />
      <section className="panel audit">
        {results.map((r) => (
          <button key={r.id} className="audit-line" onClick={() => inspect(r)}>
            <b>{r.title}</b>
            {r.verified && r.required > 0 ? (
              <Bar
                value={r.current}
                max={r.required}
                green={r.status === "충족"}
              />
            ) : (
              <div />
            )}
            <span>
              {r.required && r.verified
                ? r.current + " / " + r.required + r.unit
                : "–"}
            </span>
            <span
              className={
                r.status === "충족"
                  ? "ok"
                  : r.status === "미충족"
                    ? "warning"
                    : "muted"
              }
            >
              {r.status}
            </span>
            <ChevronRight size={16} />
            <small className="print-only">
              {r.description} · {r.missing.join(", ")} · {r.source}
            </small>
          </button>
        ))}
      </section>
    </div>
  );
}
