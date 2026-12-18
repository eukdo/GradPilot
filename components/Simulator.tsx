"use client";
import { useState } from "react";
import { ArrowRight, Plus, RotateCcw, X } from "lucide-react";
import { activePlan, ordered, period, planned, termGPAs } from "@/lib/academic";
import { forProgram } from "@/lib/major-scope";
import {
  earned,
  evaluate,
  gpa,
  needed,
  retakeBalance,
  basePolicy,
  schools,
} from "@/lib/engine";
import { grades, type Data, type Course, uid } from "@/lib/types";
import "./simulator.css";

const numeric = (c: Course) =>
  c.accepted !== false && c.credits > 0 && /^[ABCD][0+-]$|^F$/.test(c.grade);
const display = (rows: Course[], scale: 4.3 | 4.5, major = false) =>
  rows.some((c) => numeric(c) && (!major || c.category.startsWith("전공")))
    ? gpa(rows, scale, major).toFixed(2)
    : "–";

function History({ data }: { data: Data }) {
  const [major, choose] = useState(false);
  const values = termGPAs(data).flatMap((t) => {
    const value = major ? t.major : t.all;
    return value === null ||
      !data.courses.some(
        (c) =>
          period(c) === t.label &&
          numeric(c) &&
          (!major || c.category.startsWith("전공")),
      )
      ? []
      : [{ label: t.label, value }];
  });
  const lower = Math.max(0, Math.min(...values.map((v) => v.value), 3.3) - 0.3);
  const span = data.profile.scale - lower;
  const point = (v: number) => 22 + (92 * (data.profile.scale - v)) / span;
  const width = values.length * 76;
  return (
    <section className="panel">
      <div className="split">
        <h2>학기별 평점</h2>
        <div className="tabs">
          {["전체", "전공"].map((label, i) => (
            <button
              key={label}
              aria-pressed={major === !!i}
              onClick={() => choose(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {values.length ? (
        <div
          className="sim-history"
          tabIndex={0}
          role="region"
          aria-label="학기별 평점 기록"
        >
          <div
            style={{
              minWidth: values.length * 48,
              position: "relative",
              height: 144,
              color: major ? "var(--violet)" : "var(--accent)",
            }}
          >
            <svg
              width="100%"
              height="120"
              viewBox={"0 0 " + width + " 120"}
              preserveAspectRatio="none"
              aria-hidden
            >
              {[22, 68, 114].map((y) => (
                <line
                  key={y}
                  x1="0"
                  y1={y}
                  x2={width}
                  y2={y}
                  stroke="var(--line)"
                  strokeDasharray="4 4"
                />
              ))}
              <polyline
                vectorEffect="non-scaling-stroke"
                points={values
                  .map(({ value }, i) => i * 76 + 38 + "," + point(value))
                  .join(" ")}
                stroke="currentColor"
                fill="none"
                strokeWidth="2.2"
              />
            </svg>
            {values.map(({ label, value }, i) => (
              <div
                className="sim-point"
                key={label}
                style={{ left: ((i + 0.5) * 100) / values.length + "%" }}
              >
                <span title={label}>
                  {label.slice(2).replace("년 ", "·").replace("학기", "")}
                </span>
                <strong style={{ top: point(value) }}>
                  {value.toFixed(2)}
                </strong>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <p className="muted">평점에 반영할 이수 과목이 없습니다.</p>
      )}
    </section>
  );
}

export default function Simulator({
  data,
  save,
}: {
  data: Data;
  save: (data: Data, message: string) => void;
}) {
  const { courses, profile } = data;
  const { scale } = profile;
  const [target, setTarget] = useState<string | null>(null);
  const [extra, setExtra] = useState<string | null>(null);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [repeat, setRepeat] = useState<Course[]>([]);
  const [selected, select] = useState("");
  const plan = activePlan(data);
  const goal = target === null ? data.target : Number(target);
  const goalValid = target !== "" && goal >= 0 && goal <= scale;
  const policy = schools.includes(profile.school)
    ? basePolicy.gradePolicy
    : undefined;
  const total = evaluate(profile, courses).find(
    (r) => r.id === "total" && r.verified,
  )?.required;
  const candidates = ordered([
    ...courses.filter((c) => c.grade === "이수 중"),
    ...planned(plan),
    ...repeat,
  ]).filter((c) => c.accepted !== false);
  const simulation = candidates
    .filter((c) => changes[c.id])
    .map((c) => ({ ...c, grade: changes[c.id] }));
  const projected = [
    ...courses.filter((c) => c.grade !== "이수 중"),
    ...simulation,
  ];
  const balance = policy && retakeBalance(courses);
  const forecast = policy && retakeBalance(projected);
  const exhausted = forecast?.remaining === 0;
  const left = total ? Math.max(0, total - earned(projected)) : null;
  const credits = extra === null ? left : Number(extra);
  const valid =
    goalValid &&
    credits !== null &&
    extra !== "" &&
    credits >= 0 &&
    credits <= 300;
  const avg = valid ? needed(projected, scale, goal, credits) : 0;
  const impossible = valid && avg > scale;
  const latest = new Map<string, Course>();
  for (const c of ordered(courses.filter(numeric)))
    latest.set(c.code || c.name, c);
  const options = [...latest.values()].filter(
    (c) => !candidates.some((x) => (x.code || x.name) === (c.code || c.name)),
  );
  const assigned = options.find((c) => c.id === selected);
  const available = grades.filter(
    (g) =>
      !["이수 중", "인정"].includes(g) && (scale === 4.3 || !g.endsWith("-")),
  );
  function add() {
    if (!assigned || exhausted) return;
    const year =
      (ordered([...courses, ...candidates]).at(-1)?.year ??
        new Date().getFullYear()) + 1;
    const id = uid();
    setRepeat([
      ...repeat,
      { ...assigned, year, term: "1학기", retake: true, id },
    ]);
    setChanges({ ...changes, [id]: "A0" });
    select("");
  }
  return (
    <div className="simulator stack">
      <div className="sim-top">
        <section className="panel">
          <div className="split">
            <h2>평점 변화</h2>
            <span className="muted">{scale} 만점</span>
          </div>
          <div className="sim-kpis" aria-live="polite">
            {[false, true].map((major) => (
              <div key={String(major)}>
                <span className="muted">{major ? "전공" : "전체"} 평점</span>
                <div>
                  {display(forProgram(profile, courses), scale, major)}
                  <ArrowRight size={16} />
                  <strong>
                    {display(forProgram(profile, projected), scale, major)}
                  </strong>
                </div>
              </div>
            ))}
          </div>
          <small className="muted">
            현재 평점에서 입력한 {simulation.length}과목을 반영한 예상 평점으로
            표시합니다.
          </small>
        </section>
        <History data={data} />
      </div>
      <section className="panel sim-goal">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (goalValid) {
              save({ ...data, target: goal }, "목표 평점을 저장했습니다.");
              setTarget(null);
            }
          }}
        >
          <label>
            목표 평점
            <input
              required
              type="number"
              min="0"
              max={scale}
              step=".01"
              value={target ?? data.target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <label>
            추가 이수 학점
            <input
              type="number"
              min="0"
              max="300"
              step=".5"
              placeholder="학점 입력"
              value={extra ?? left ?? ""}
              onChange={(e) => setExtra(e.target.value)}
            />
          </label>
          <button
            className="btn primary"
            disabled={!goalValid || goal === data.target}
          >
            목표 저장
          </button>
        </form>
        <div aria-live="polite" className="sim-result">
          <span className="muted">목표 달성에 필요한 평균</span>
          <strong style={impossible ? { color: "var(--danger)" } : undefined}>
            {!valid
              ? "입력 확인"
              : impossible
                ? "현재 조건에서 달성 불가"
                : credits === 0
                  ? "목표 달성"
                  : (Math.ceil(avg * 100 - 1e-8) / 100).toFixed(2) + " 이상"}
          </strong>
        </div>
        <small className="muted">
          예상 성적을 먼저 반영하고 추가 학점은 모두 등급이 있는 신규 과목으로
          계산합니다.{" "}
          {left !== null && (
            <button type="button" onClick={() => setExtra(null)}>
              남은 졸업 학점 적용 ({left}학점)
            </button>
          )}
        </small>
      </section>
      <section className="panel">
        <div className="split wrap">
          <h2>예상 성적</h2>
          <button
            className="btn"
            onClick={() => {
              setChanges({});
              setRepeat([]);
              setExtra(null);
              setTarget(null);
              select("");
            }}
          >
            <RotateCcw size={15} />
            초기화
          </button>
        </div>
        <p className="muted">
          {plan.name} · 이수 중이거나 계획한 과목에 성적을 입력하세요. 이수
          기록은 바뀌지 않습니다.
        </p>
        {balance && forecast && (
          <div className="sim-balance" aria-live="polite">
            <div className="split wrap">
              <strong>남은 재수강권 {balance.remaining}회</strong>
              <span>
                총 {balance.limit}회 중 {balance.history.length}회 사용
              </span>
            </div>
            {balance.history.length > 0 && (
              <details>
                <summary>사용 내역 보기</summary>
                {balance.history.map((c) => (
                  <small key={c.id} className="block">
                    {period(c)} · {c.name}
                  </small>
                ))}
              </details>
            )}
            {forecast.history.length > balance.history.length && (
              <b>예상 성적 반영 후 {forecast.remaining}회 남음</b>
            )}
            {forecast.history.length > forecast.limit &&
              forecast.history.length > balance.history.length && (
                <small className="warning">
                  예상 성적에 남은 재수강권을 초과한 과목이 있습니다.
                </small>
              )}
            <small className="muted">
              등록한 성적 기준입니다. 이전 성적이 빠졌다면 이수 내역에서 해당
              과목에 재수강을 체크하세요.
            </small>
          </div>
        )}
        <div className="sim-add">
          <select
            aria-label="재수강 과목 선택"
            disabled={exhausted}
            value={selected}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">재수강 과목 선택</option>
            {options.map((c) => (
              <option value={c.id} key={c.id}>
                {c.name} · {c.grade}
              </option>
            ))}
          </select>
          <button
            className="btn"
            disabled={!assigned || exhausted}
            onClick={add}
          >
            <Plus size={16} />
            재수강 추가
          </button>
        </div>
        <small className="muted">
          {policy ? (
            <>
              {"재수강 성적 상한 " + policy.cap.toFixed(1) + " · "}
              <a href={policy.source} target="_blank" rel="noreferrer">
                학사 기준 확인
              </a>
            </>
          ) : (
            "재수강 기준 확인 필요"
          )}
        </small>
        {!candidates.length && (
          <p className="muted">
            학기별 계획에 과목을 추가하거나 재수강 과목을 선택하세요.
          </p>
        )}
        <div>
          {candidates.map((c) => {
            const isRepeat = repeat.includes(c);
            return (
              <div className="sim-course" key={c.id}>
                <div>
                  <b>{c.name}</b>
                  <small className="muted">
                    {isRepeat ? "재수강 · 기존 " + c.grade : period(c)} ·{" "}
                    {c.credits}학점
                  </small>
                </div>
                {isRepeat && (
                  <button
                    className="icon-btn"
                    aria-label={c.name + " 재수강 취소"}
                    onClick={() => setRepeat(repeat.filter((x) => x !== c))}
                  >
                    <X size={16} />
                  </button>
                )}
                <select
                  aria-label={c.name + " 예상 성적"}
                  value={changes[c.id] ?? ""}
                  onChange={(e) =>
                    setChanges({ ...changes, [c.id]: e.target.value })
                  }
                >
                  <option value="">미반영</option>
                  {available
                    .filter((g) => !isRepeat || !["A+", "P", "NP"].includes(g))
                    .map((g) => (
                      <option key={g}>{g}</option>
                    ))}
                </select>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
