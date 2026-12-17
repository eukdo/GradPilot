"use client";
import { useEffect, useState } from "react";
import Papa from "papaparse";
import {
  asSections,
  collisionWarnings,
  handbook,
  scheduleFor,
  type SectionRow,
  type TimetableOptions,
} from "@/lib/timetable";
import {
  parseSectionTable,
  periods,
  workbookRows,
} from "@/lib/section-rows.mjs";
import type { Semester } from "@/lib/types";
import type { Options } from "@/lib/recommender";

export function useNoticeFeed() {
  const [feed, set] = useState<{ rows: SectionRow[]; label: string }>({
    rows: [],
    label: "학부대학 교양 공지 확인 중…",
  });
  useEffect(() => {
    const ctrl = new AbortController();
    fetch("/api/yonsei", { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        const rows = asSections(
          data.groups.flatMap((g: { rows: unknown[] }) => g.rows),
        );
        if (!rows.length) throw Error();
        set({
          rows,
          label:
            "교양 공지 " +
            data.groups.length +
            "건 확인 · " +
            new Date(data.checked).toLocaleDateString("ko-KR"),
        });
      })
      .catch(() => {
        if (!ctrl.signal.aborted)
          set({ rows: [], label: "교양 공지 연결 실패 · 저장된 자료 사용" });
      });
    return () => ctrl.abort();
  }, []);
  return feed;
}
export function TimePlan({
  config,
  feed,
  onChange,
}: {
  config: Options;
  feed: ReturnType<typeof useNoticeFeed>;
  onChange: (v: TimetableOptions) => void;
}) {
  const t = config.timetable!;
  const change = (patch: Partial<TimetableOptions>) =>
    onChange({ ...t, ...patch });
  const [raw, text] = useState("");
  const [error, fail] = useState("");
  const [reading, setReading] = useState(false);
  const [term, setTerm] = useState(config.start.year + "-" + config.start.term);
  const terms = Array.from({ length: config.count }, (_, i) => {
    const index = i + Number(config.start.term === "2학기");
    const year = config.start.year + Math.floor(index / 2),
      name = index % 2 ? "2학기" : "1학기";
    const schedule = scheduleFor(year, name, {
      ...t,
      notices: feed.rows,
      unavailable: "",
    });
    return { label: year + "-" + name, schedule };
  });
  const fallback = terms.some((m) => m.label === term) ? term : terms[0].label;
  async function read(files?: File[]) {
    fail("");
    setReading(true);
    try {
      const items: unknown[] = [];
      const parse = (value: string) =>
        parseSectionTable(
          Papa.parse<string[]>(value, {
            skipEmptyLines: "greedy",
            delimiter: value.includes("\t") ? "\t" : ",",
          }).data,
          fallback,
        );
      if (!files) items.push(...parse(raw));
      else
        for (const file of files) {
          if (file.size > 8 * 1024 * 1024)
            throw Error("파일당 8MB 이하로 선택하세요.");
          if (/\.xlsx$/i.test(file.name)) {
            const { Workbook } = await import("exceljs");
            items.push(
              ...(await workbookRows(
                Workbook,
                await file.arrayBuffer(),
                fallback,
              )),
            );
          } else items.push(...parse(await file.text()));
        }
      const rows = asSections(items);
      if (!rows.length)
        throw Error(
          "읽을 수 있는 분반이 없습니다. 학기, 학정번호-분반-실습, 학점, 캠퍼스, 강의시간을 확인하세요.",
        );
      const merged = new Map(
        [...(t.imported ?? []), ...rows].map((row) => [row[0] + row[1], row]),
      );
      change({ imported: [...merged.values()] });
      text("");
    } catch (e) {
      fail(e instanceof Error ? e.message : "파일 형식을 확인하세요.");
    } finally {
      setReading(false);
    }
  }
  return (
    <fieldset className="schedule-input">
      <legend>수강편람과 시간표</legend>
      <label>
        시간표 적용 방식
        <select
          value={t.mode}
          onChange={(e) =>
            change({ mode: e.target.value as TimetableOptions["mode"] })
          }
        >
          <option value="practice">
            실제 분반 우선 · 자료 없는 미래 학기는 2026년 기준 모의 설계
          </option>
          <option value="only">실제 분반이 있는 학기만 설계</option>
          <option value="auto">자료 없는 학기는 시간표 없이 과목만 추천</option>
        </select>
      </label>
      <div className="schedule-sources" aria-live="polite">
        {terms.map(({ label, schedule }) => (
          <small key={label} className={schedule ? "" : "warning"}>
            {label} ·{" "}
            {!schedule
              ? "분반 자료 없음"
              : (schedule.simulation
                  ? schedule.sourceTerm + " 기준 모의 시간표"
                  : "편람 반영") +
                " · " +
                schedule.count.toLocaleString() +
                "분반"}
          </small>
        ))}
      </div>
      {terms.some((x) => x.schedule?.simulation) && (
        <small className="muted">
          해당 학기 자료가 없으면 2026년 같은 학기 분반으로 시간 겹침을
          검사합니다. 실제 개설 여부와 시간은 달라질 수 있습니다.
        </small>
      )}
      {t.mode === "auto" && terms.some((x) => !x.schedule) && (
        <small className="warning">
          예상 계획은 개설·시간 검사가 적용되지 않습니다. 편람을 가져오거나 모의
          설계를 선택하세요.
        </small>
      )}
      <small className="muted">
        {feed.label} · 전공은 2026년 12월 18일 조회한 일부 학과 자료입니다. 시간
        미정과 폐강은 추천에서 제외합니다.
      </small>
      <div className="ai-grid">
        <label>
          캠퍼스
          <select
            value={t.campus ?? ""}
            onChange={(e) => change({ campus: e.target.value })}
          >
            <option value="">신촌 + 국제</option>
            <option>신촌</option>
            <option>국제</option>
          </select>
        </label>
        <label>
          피할 시간 (교시)
          <input
            placeholder="월1,2/금5"
            value={t.unavailable ?? ""}
            maxLength={140}
            onChange={(e) => change({ unavailable: e.target.value })}
          />
        </label>
      </div>
      <details>
        <summary>
          최신 편람 가져오기{" "}
          {t.imported?.length ? "· " + t.imported.length + "분반" : ""}
        </summary>
        <div className="stack">
          <small>
            <a href={handbook} target="_blank" rel="noreferrer">
              연세포탈 수강편람 ↗
            </a>{" "}
            또는{" "}
            <a
              href="https://universitycollege.yonsei.ac.kr/uc/notice/student-notice.do?mode=list&srSearchKey=article_title&srSearchVal=개설%20교양교과목"
              target="_blank"
              rel="noreferrer"
            >
              학부대학 공지 ↗
            </a>
            에서 받은 표를 사용하세요. 같은 학기·과목의 기존 분반을 대체하므로
            원하는 분반을 모두 포함하세요.
          </small>
          <label>
            학기 표시가 없는 파일의 적용 학기
            <select value={fallback} onChange={(e) => setTerm(e.target.value)}>
              {terms.map((m) => (
                <option key={m.label}>{m.label}</option>
              ))}
            </select>
          </label>
          <input
            type="file"
            multiple
            aria-label="수강편람 파일"
            accept=".csv,.tsv,.xlsx"
            disabled={reading}
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) void read(files);
            }}
          />
          <label>
            표 붙여넣기
            <textarea
              rows={3}
              value={raw}
              maxLength={1000000}
              onChange={(e) => text(e.target.value)}
              placeholder={"학기\t학정번호-분반-실습\t학점\t캠퍼스\t강의시간"}
            />
          </label>
          <small className="muted">
            다섯 칸을 탭으로 구분하세요. 예시
            <br />
            2026-1학기　BIZ1101-01-00　3　신촌　월7,8,수8
          </small>
          <button
            type="button"
            className="btn"
            disabled={reading || !raw.trim()}
            onClick={() => read()}
          >
            붙여넣은 분반 반영
          </button>
          {error && (
            <small role="alert" className="warning">
              {error}
            </small>
          )}
          {t.imported?.length ? (
            <>
              <small>
                {[...new Set(t.imported.map((r) => r[0]))].join(", ")} ·{" "}
                {t.imported.length}분반을 읽었습니다.
              </small>
              <button
                type="button"
                className="btn"
                onClick={() => change({ imported: [] })}
              >
                가져온 분반 제외
              </button>
            </>
          ) : null}
          <small className="muted">
            파일은 브라우저에서만 읽습니다. 저장한 계획에는 선택된 분반과
            강의시간만 남습니다.
          </small>
        </div>
      </details>
    </fieldset>
  );
}
export function Week({ s }: { s: Semester }) {
  const slots = s.courses.map(
    (c) => periods(c.meeting?.time ?? "") as number[],
  );
  const missing = slots.filter((list) => !list.length).length;
  if (!s.courses.length) return null;
  if (missing === s.courses.length)
    return (
      <small className="warning">
        분반 미배정 · 시간 겹침을 검사하지 않았습니다.
      </small>
    );
  const sources = new Set(
    s.courses.flatMap((c) => (c.meeting ? [c.meeting.sourceTerm] : [])),
  );
  const [term] = sources;
  const source =
    sources.size > 1
      ? "서로 다른 학기 자료가 포함된 모의 시간표"
      : term === s.year + "-" + s.term
        ? "해당 학기 실제 분반"
        : term + " 기준 모의 시간표";
  const status = collisionWarnings(s.courses).length
    ? "시간 겹침 있음"
    : missing
      ? "배정된 과목끼리 겹침 없음"
      : "시간 겹침 없음";
  return (
    <div className="schedule-week">
      <b>
        {source} · {status}
      </b>
      {missing > 0 && (
        <small className="block warning">
          {missing}과목은 분반이 없어 검사에서 제외했습니다.
        </small>
      )}
      {Array.from("월화수목금토일").map((day, i) => {
        const entries = s.courses
          .map((c, j) => ({
            c,
            hours: slots[j]
              .filter((n) => Math.floor(n / 32) === i)
              .map((n) => (n % 32) - 1),
          }))
          .filter((item) => item.hours.length)
          .sort((a, b) => a.hours[0] - b.hours[0]);
        return entries.length ? (
          <div key={day}>
            <strong>{day}</strong>
            <div>
              {entries.map(({ c, hours }) => (
                <span key={c.id}>
                  {hours.join(",")}교시 {c.name} · {c.meeting?.campus}
                </span>
              ))}
            </div>
          </div>
        ) : null;
      })}
    </div>
  );
}
