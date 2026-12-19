"use client";
import { useEffect, useMemo, useState } from "react";
import { Copy, Printer, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { Button } from "@/components/ui";
import {
  RETRO_KEY,
  defaultTerm,
  readNotes,
  retro,
  retroTerms,
  retroText,
  type RetroNotes,
} from "@/lib/retro";
import type { Data } from "@/lib/types";
import "./retro.css";

const f = (x: number | null) => (x === null ? "–" : x.toFixed(2));

/** 학기 회고: one semester on one printable page, with the owner's notes. */
export function Retro({ data }: { data: Data }) {
  const terms = useMemo(() => retroTerms(data), [data]);
  const [label, setLabel] = useState(() => defaultTerm(data)?.label ?? ""),
    [notes, setNotes] = useState<RetroNotes>({}),
    [ready, setReady] = useState(false),
    [copied, setCopied] = useState("");
  useEffect(() => {
    setNotes(readNotes(globalThis.localStorage));
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(RETRO_KEY, JSON.stringify(notes));
    } catch {}
  }, [notes, ready]);
  const t = terms.find((x) => x.label === label) ?? defaultTerm(data);
  const r = useMemo(() => (t ? retro(data, t) : null), [data, t]);
  if (!t || !r)
    return (
      <section className="panel empty-state">
        <h2>아직 돌아볼 학기가 없어요</h2>
        <p className="muted">이수 과목을 추가하면 학기마다 한 장으로 정리해 드려요.</p>
      </section>
    );
  const mine = notes[r.label] ?? {};
  const edit = (patch: Partial<RetroNotes[string]>) =>
    setNotes({ ...notes, [r.label]: { ...mine, ...patch } });
  const memo = (key: string, value: string) =>
    edit({ courses: { ...mine.courses, [key]: value } });
  const top = Math.max(1, ...r.categories.map((c) => c.credits));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(retroText(r, data.profile.scale, mine));
      setCopied("복사했어요.");
    } catch {
      setCopied("복사하지 못했어요.");
    }
  };
  return (
    <div className="retro stack">
      <section className="panel retro-head">
        <div className="split wrap">
          <label className="retro-term">
            <span className="sr-only">학기</span>
            <select value={r.label} onChange={(e) => setLabel(e.target.value)}>
              {terms.map((x) => (
                <option key={x.label} value={x.label}>
                  {x.label}
                  {x.live ? " (진행 중)" : ""}
                </option>
              ))}
            </select>
          </label>
          <div className="row wrap no-print">
            <Button variant="outline" onClick={copy}>
              <Copy size={16} /> 글로 복사
            </Button>
            <Button variant="outline" onClick={() => print()}>
              <Printer size={16} /> 한 장으로 인쇄
            </Button>
          </div>
        </div>
        {copied && (
          <p className="hint no-print" role="status">
            {copied}
          </p>
        )}
        {r.pending > 0 && (
          <p className="muted small">
            성적이 아직 안 나온 과목 {r.pending}개는 평점에서 빠져 있어요.
          </p>
        )}
        <div className="retro-stats">
          <div>
            <p>이수 학점</p>
            <div className="metric">
              {r.earned} <span>/ 신청 {r.attempted}</span>
            </div>
          </div>
          <div>
            <p>학기 평점</p>
            <div className="metric">
              {f(r.gpa)} <span>/ {data.profile.scale}</span>
            </div>
            {r.change !== null && r.change !== 0 && (
              <p className={"retro-change " + (r.change > 0 ? "up" : "down")}>
                {r.change > 0 ? <TrendingUp size={15} /> : <TrendingDown size={15} />}
                지난 학기보다 {r.change > 0 ? "+" : ""}
                {r.change.toFixed(2)}
              </p>
            )}
          </div>
          <div>
            <p>전공 평점</p>
            <div className="metric">{f(r.major)}</div>
          </div>
          <div>
            <p>누적 평점</p>
            <div className="metric">{f(r.cumulative)}</div>
          </div>
        </div>
      </section>

      <div className="retro-grid">
        <section className="panel">
          <h2>들은 과목</h2>
          <ul className="retro-courses">
            {r.courses.map((c) => {
              const key = c.code || c.id;
              return (
                <li key={c.id}>
                  <div className="retro-course">
                    <span className={"retro-grade g-" + c.grade.charAt(0)}>
                      {c.grade}
                    </span>
                    <div className="truncate">
                      <b>{c.name}</b>
                      <small>
                        {[c.category, c.credits + "학점", c.retake && "재수강"]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </div>
                  </div>
                  <input
                    aria-label={c.name + " 메모"}
                    placeholder="한 줄 메모 (과제량, 시험, 다시 듣는다면…)"
                    maxLength={120}
                    value={mine.courses?.[key] ?? ""}
                    onChange={(e) => memo(key, e.target.value)}
                  />
                </li>
              );
            })}
          </ul>
        </section>

        <div className="stack">
          {r.best.length > 0 && (
            <section className="panel retro-best">
              <h2>
                <Trophy size={18} /> 이번 학기 베스트
              </h2>
              <ul>
                {r.best.map((c) => (
                  <li key={c.id}>
                    {c.name} <b>{c.grade}</b>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="panel">
            <h2>영역별 학점</h2>
            <ul className="retro-bars">
              {r.categories.map((c) => (
                <li key={c.name}>
                  <span>{c.name}</span>
                  <div className="meter">
                    <div style={{ width: (c.credits / top) * 100 + "%" }} />
                  </div>
                  <b>{c.credits}</b>
                </li>
              ))}
            </ul>
            {r.grades.length > 0 && (
              <p className="muted small retro-dist">
                {r.grades.map((g) => `${g.grade} ${g.count}`).join(" · ")}
              </p>
            )}
          </section>
          <section className="panel retro-notes">
            <label>
              <b>돌아보며</b>
              <textarea
                rows={3}
                maxLength={600}
                placeholder="잘한 점, 힘들었던 점"
                value={mine.summary ?? ""}
                onChange={(e) => edit({ summary: e.target.value })}
              />
            </label>
            <label>
              <b>다음 학기엔</b>
              <textarea
                rows={3}
                maxLength={600}
                placeholder="바꾸고 싶은 것, 꼭 챙길 것"
                value={mine.next ?? ""}
                onChange={(e) => edit({ next: e.target.value })}
              />
            </label>
            <p className="muted small no-print">메모는 이 기기에만 저장돼요.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
