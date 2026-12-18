"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  FileUp,
  ClipboardPaste,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { categories, grades, termKey, type Course } from "@/lib/types";
import { catalogFor, examplesFor } from "@/lib/program-courses";
import type { Profile, Subject } from "@/lib/types";
import { exportCSV, parseDelimited, type Entry } from "@/lib/import";
import { consolidate, readBatch, type ImportInfo } from "@/lib/import-batch";
import { readFile } from "@/lib/import-reader";
import { Modal } from "./ui";
import { meetingText } from "@/lib/timetable";
import Editor, { blank } from "./course-editor";
import { LiveCourseInfo } from "./Syllabus";
import { ReviewBadges, ReviewTrial } from "./Reviews";
import { reviewCode } from "@/lib/reviews";
import { normalCode } from "@/lib/import";
import "./course-styles.css";

type Props = {
  profile: Profile;
  courses: Course[];
  save: (courses: Course[], message: string) => void;
  importOpen: boolean;
  addOpen?: boolean;
  onClose: () => void;
  scale: 4.3 | 4.5;
};
type Editing = {
  mode: "review" | "add" | "edit" | "bulk";
  initial: Entry[];
  info?: ImportInfo;
};
function download(rows: Course[], name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([exportCSV(rows)], { type: "text/csv;charset=utf-8" }),
  );
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function Import({
  catalog,
  example,
  close,
  next,
  existing,
  scale,
}: {
  catalog: Subject[];
  example: string;
  close: () => void;
  existing: Course[];
  scale: number;
  next: (entries: Entry[], info: ImportInfo) => void;
}) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [paste, setPaste] = useState("");
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  const [method, setMethod] = useState<"file" | "paste">("file");
  function review(entries: Entry[], files = 0, failures: string[] = []) {
    setErr("");
    if (!entries.length)
      return setErr(
        failures.join("\n") ||
          "과목을 찾지 못했습니다. 학정번호 또는 과목명과 성적이 있는지 확인하세요.",
      );
    const { rows, skipped } = consolidate(entries, existing, scale);
    if (!rows.length)
      return setErr(
        [
          ...failures,
          "읽은 " +
            skipped +
            "개 과목은 모두 등록되어 있어요. 기존 내역을 유지했습니다.",
        ].join("\n"),
      );
    if (rows.length > 250)
      return setErr(
        "새 과목은 한 번에 250개까지 검토할 수 있습니다. 파일을 나눠 주세요.",
      );
    next(rows, { files, skipped, failures });
  }
  async function read(files: File[]) {
    if (!files.length || ctrl.current) return;
    setDrag(false);
    setBusy("파일 읽는 중");
    setErr("");
    const controller = new AbortController();
    ctrl.current = controller;
    try {
      const result = await readBatch(
        files,
        controller.signal,
        (file, report) => readFile(file, catalog, report, controller.signal),
        setBusy,
      );
      if (!controller.signal.aborted)
        review(result.entries, files.length, result.failures);
    } catch (e) {
      if (!controller.signal.aborted)
        setErr(
          e instanceof RangeError
            ? e.message
            : "읽는 중 문제가 생겼습니다. 다시 선택해 주세요.",
        );
    } finally {
      ctrl.current = null;
      setBusy("");
    }
  }
  return (
    <Modal title="성적표 가져오기" close={close}>
      <div className="stack cr-import">
        <div className="cr-method">
          <button
            aria-pressed={method === "file"}
            disabled={!!busy}
            onClick={() => {
              setMethod("file");
              setErr("");
            }}
          >
            <FileUp size={16} />
            파일 여러 개
          </button>
          <button
            aria-pressed={method === "paste"}
            disabled={!!busy}
            onClick={() => {
              setMethod("paste");
              setErr("");
            }}
          >
            <ClipboardPaste size={16} />
            표·텍스트 붙여넣기
          </button>
        </div>
        {method === "file" ? (
          <>
            <p>
              전체 성적표 한 장이나 학기별 파일을 한꺼번에 선택하세요. 저장 전에 전공 인정과 미분류 과목을 확인하세요.
            </p>
            <label
              className={"cr-drop" + (drag ? " active" : "")}
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void read(Array.from(e.dataTransfer.files));
              }}
            >
              <input
                type="file"
                multiple
                aria-label="성적표 파일 선택"
                className="sr-only"
                accept=".xlsx,.csv,.tsv,.pdf,.jpg,.jpeg,.png,.webp"
                disabled={!!busy}
                onChange={(e) => {
                  void read(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
              <FileUp size={28} color="var(--accent)" />
              <strong role="status">
                {busy || "파일 선택 또는 여기에 끌어놓기"}
              </strong>
              <span className="muted">
                PDF · 이미지 · CSV · TSV · XLSX
                <br />
                최대 12개 · 파일당 20MB · 합계 100MB
              </span>
            </label>
            {busy ? (
              <button
                className="btn"
                onClick={() => {
                  ctrl.current?.abort();
                  close();
                }}
              >
                읽기 취소
              </button>
            ) : (
              <button
                className="cr-template"
                onClick={() => download([], "막학기-과목양식")}
              >
                <Download size={15} />
                CSV 양식 받기
              </button>
            )}
          </>
        ) : (
          <>
            <p>
              포털이나 엑셀에서 성적을 복사해 붙여넣으세요. 표는 열 제목까지 함께 복사하세요.
            </p>
            <div className="stack cr-paste">
              <textarea
                autoFocus
                aria-label="성적표 텍스트"
                rows={7}
                maxLength={150000}
                placeholder={example}
                value={paste}
                onChange={(e) => {
                  setPaste(e.target.value);
                  setErr("");
                }}
              />
              <small className="muted">
                학정번호와 성적만 있어도 과목명과 학점을 찾아 채웁니다.
              </small>
              <button
                className="btn primary"
                disabled={!paste.trim()}
                onClick={() => review(parseDelimited(paste, catalog))}
              >
                붙여넣은 내역 검토
              </button>
            </div>
          </>
        )}
        {err && (
          <p role="alert" className="cr-issue">
            {err}
          </p>
        )}
        <small className="muted">
          이름과 학번은 가려 주세요. 파일은 이 기기에서만 분석하고 저장하지 않습니다.
        </small>
      </div>
    </Modal>
  );
}
const termOf = (c: Course) => c.year + "년 " + c.term;
export default function Courses({
  courses,
  save,
  importOpen,
  addOpen,
  onClose,
  profile,
  scale,
}: Props) {
  const catalog = catalogFor(profile);
  const examples = useMemo(() => examplesFor(profile), [profile]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState("최신 학기순");
  const [ids, setIds] = useState<string[]>([]);
  const [removing, setRemoving] = useState<string[]>([]);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [importing, setImporting] = useState(false);
  const [reviewing, setReviewing] = useState<Course | null>(null);
  useEffect(() => {
    if (addOpen) setEditing({ mode: "add", initial: [blank()] });
  }, [addOpen]);
  const sorted = [...courses].sort((a, b) => termKey(b) - termKey(a));
  const terms = Array.from(new Set(sorted.map(termOf)));
  const visible = sorted.filter(
    (c) =>
      (!term || termOf(c) === term) &&
      (!category || c.category === category) &&
      (c.name + " " + c.code)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (sort === "과목명순")
    visible.sort((a, b) => a.name.localeCompare(b.name, "ko"));
  if (sort === "학점 높은순") visible.sort((a, b) => b.credits - a.credits);
  if (sort === "성적 높은순")
    visible.sort(
      (a, b) =>
        grades.findIndex((g) => g === a.grade) -
        grades.findIndex((g) => g === b.grade),
    );
  if (sort === "오래된 학기순") visible.sort((a, b) => termKey(a) - termKey(b));
  const grouped = sort.includes("학기");
  const blocks = grouped
    ? Array.from(new Set(visible.map(termOf))).map((t) => ({
        t,
        rows: visible.filter((c) => termOf(c) === t),
      }))
    : [{ t: "", rows: visible }];
  const all = visible.length > 0 && visible.every((c) => ids.includes(c.id));
  const selected = visible.filter((c) => ids.includes(c.id));
  function edit(rows: Course[], bulk = false) {
    setEditing({
      mode: bulk ? "bulk" : "edit",
      initial: rows.map((course) => ({ course, notes: [] })),
    });
  }
  function reset() {
    setIds([]);
    setCategory("");
    setTerm("");
    setQuery("");
  }
  function close() {
    setRemoving([]);
    setReviewing(null);
    setEditing(null);
    setImporting(false);
    if (importOpen || addOpen) onClose();
  }
  function commit(next: Course[]) {
    save(
      next,
      removing.length ? "과목을 삭제했습니다." : "이수 내역을 저장했습니다.",
    );
    close();
    reset();
  }
  return (
    <div className="stack cr-page">
      <div className="split cr-wrap">
        <div className="row cr-wrap">
          <label className="search-field cr-search">
            <Search size={16} />
            <input
              aria-label="이수 과목 검색"
              placeholder="과목명, 학정번호 검색"
              value={query}
              onChange={(e) => {
                setIds([]);
                setQuery(e.target.value);
              }}
            />
          </label>
          <select
            aria-label="이수 구분 필터"
            value={category}
            onChange={(e) => {
              setIds([]);
              setCategory(e.target.value);
            }}
          >
            <option value="">전체 구분</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select
            aria-label="학기 필터"
            value={term}
            onChange={(e) => {
              setIds([]);
              setTerm(e.target.value);
            }}
          >
            <option value="">전체 학기</option>
            {terms.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="row cr-wrap">
          <button className="btn" onClick={() => setImporting(true)}>
            <Upload size={16} />
            가져오기
          </button>
          <button
            className="btn primary"
            onClick={() => setEditing({ mode: "add", initial: [blank()] })}
          >
            <Plus size={16} />
            과목 추가
          </button>
        </div>
      </div>
      <ReviewTrial
        courses={courses}
        review={(c) => setReviewing(courses.find((x) => x.id === c.id) ?? c)}
      />
      <div className="panel cr-list">
        <div className="split cr-wrap cr-controls">
          {selected.length ? (
            <div className="row cr-wrap">
              <strong>{selected.length}개 선택</strong>
              <button className="btn" onClick={() => edit(selected, true)}>
                일괄 수정
              </button>
              <button
                className="btn danger"
                onClick={() => setRemoving(selected.map((c) => c.id))}
              >
                삭제
              </button>
            </div>
          ) : (
            <h2>총 {visible.length}과목</h2>
          )}
          <div className="row cr-wrap">
            <select
              aria-label="정렬"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {[
                "최신 학기순",
                "오래된 학기순",
                "과목명순",
                "학점 높은순",
                "성적 높은순",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              className="btn"
              disabled={!visible.length}
              onClick={() =>
                download(
                  selected.length ? selected : visible,
                  "막학기-이수내역",
                )
              }
            >
              <Download size={15} />
              {selected.length ? "선택 내보내기" : "내보내기"}
            </button>
          </div>
        </div>
        {!visible.length ? (
          <div className="cr-empty">
            {courses.length ? (
              <>
                <p>조건에 맞는 과목이 없습니다.</p>
                <button className="btn" onClick={reset}>
                  필터 초기화
                </button>
              </>
            ) : (
              <p>성적표를 가져오거나 과목을 직접 추가해 보세요.</p>
            )}
          </div>
        ) : (
          <div className="cr-scroll">
            <table>
              <thead>
                <tr>
                  <th>
                    <input
                      type="checkbox"
                      aria-label="모든 과목 선택"
                      checked={all}
                      ref={(el) => {
                        if (el) el.indeterminate = !!selected.length && !all;
                      }}
                      onChange={() =>
                        setIds(all ? [] : visible.map((c) => c.id))
                      }
                    />
                  </th>
                  <th>과목명</th>
                  <th>이수 구분</th>
                  {!grouped && <th>학기</th>}
                  <th>학점</th>
                  <th>성적</th>
                  <th aria-label="수정 및 삭제"></th>
                </tr>
              </thead>
              {blocks.map(({ t, rows }) => (
                <tbody key={t}>
                  {grouped && (
                    <tr>
                      <th className="cr-group" scope="rowgroup" colSpan={6}>
                        {t}
                        <span>{rows.length}과목</span>
                      </th>
                    </tr>
                  )}
                  {rows.map((c) => (
                    <tr
                      key={c.id}
                      className={ids.includes(c.id) ? "cr-selected" : ""}
                    >
                      <td>
                        <input
                          type="checkbox"
                          aria-label={c.name + " 선택"}
                          checked={ids.includes(c.id)}
                          onChange={(e) =>
                            setIds(
                              e.target.checked
                                ? [...ids, c.id]
                                : ids.filter((id) => id !== c.id),
                            )
                          }
                        />
                      </td>
                      <td>
                        <button className="cr-link" onClick={() => edit([c])}>
                          {c.name}
                        </button> <ReviewBadges code={normalCode(c.code)} />
                        <div className="muted">
                          {c.code}
                          {c.retake ? " · 재수강" : ""}
                          {c.accepted === false ? " · 인정 제외" : ""}
                          {c.meeting ? " · " + meetingText(c) : ""}
                        </div>
                      </td>
                      <td>{c.category}</td>
                      {!grouped && <td>{termOf(c)}</td>}
                      <td>{c.credits}</td>
                      <td>{c.grade}</td>
                      <td>
                        <div className="row">
                          {reviewCode.test(normalCode(c.code)) && (
                            <button
                              className="icon-btn"
                              aria-label={c.name + " 강의평"}
                              title="강의평"
                              onClick={() => setReviewing(c)}
                            >
                              <Star size={15} />
                            </button>
                          )}
                          <button
                            className="icon-btn"
                            aria-label={c.name + " 수정"}
                            onClick={() => edit([c])}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            className="icon-btn"
                            aria-label={c.name + " 삭제"}
                            onClick={() => setRemoving([c.id])}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </div>
      {(importing || importOpen) && !editing && (
        <Import
          catalog={catalog}
          example={examples.paste}
          close={close}
          existing={courses}
          scale={scale}
          next={(initial, info) =>
            setEditing({ initial, info, mode: "review" })
          }
        />
      )}
      {editing && (
        <Editor
            profile={profile}
          catalog={catalog}
          {...editing}
          courses={courses}
          close={close}
          commit={commit}
          scale={scale}
        />
      )}
      {reviewing && (
        <Modal title="강의 정보" close={close}>
          <LiveCourseInfo
            code={normalCode(reviewing.code)}
            name={reviewing.name}
            taken
          />
        </Modal>
      )}
      {removing.length > 0 && (
        <Modal title="과목 삭제" close={close}>
          <div className="stack">
            <p>이수 내역에서 {removing.length}개 과목을 삭제할까요?</p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button className="btn" onClick={close}>
                취소
              </button>
              <button
                className="btn danger"
                onClick={() =>
                  commit(courses.filter((c) => !removing.includes(c.id)))
                }
              >
                삭제
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
