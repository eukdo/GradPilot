import { useMemo, useState } from "react";
import { ExternalLink, ArrowRight, Search } from "lucide-react";
import {
  history,
  years,
  source,
  liberalMatches,
  normalizeTitle,
} from "@/lib/history";
import "./explore.css";

import { catalogFor } from "@/lib/program-courses";
import { defaultSchool, schoolOf } from "@/lib/schools";
import { areaFor, suggestedCategory } from "@/lib/history";
import { type Data, type Subject } from "@/lib/types";
import type { Entry } from "@/lib/import";
import Editor, { blank } from "./course-editor";
export default function History({
  data,
  save,
  picker,
}: {
  data: Data;
  picker?: (c?: Subject) => void;
  save: (d: Data, msg: string) => void;
}) {
  const catalog = catalogFor(data.profile);
  // 요람 과목 목록은 아직 연세대 데이터뿐이라 다른 학교면 기본 학교 이름을 쓴다.
  const school = schoolOf(data.profile) ?? defaultSchool;
  const portal = school.links.portal;
  const [selected, edit] = useState<Entry | null>(null);
  const [year, choose] = useState(years[0]);
  const [liberal, toggle] = useState(true);
  const [area, filter] = useState("");
  const [query, search] = useState("");
  const [limit, show] = useState(30);
  const edition = history[year];
  const groups = [...new Set(edition.liberal.map(([group]) => group))];
  const entries = useMemo(
    () =>
      liberal
        ? edition.liberal.map(([group, name, page]) => {
            const codes = liberalMatches(name, year);
            return {
              group,
              name,
              page,
              codes,
              credits: codes.length === 1 ? edition.records[codes[0]][1] : null,
            };
          })
        : Object.entries(edition.records)
            .map(([code, [name, credits, page]]) => ({
              group: "",
              name,
              credits,
              page,
              codes: [code],
            }))
            .sort((a, b) => a.codes[0].localeCompare(b.codes[0])),
    [edition, year, liberal],
  );
  const q = normalizeTitle(query);
  const rows = entries.filter(
    (r) =>
      (!area || r.group === area) &&
      (!q ||
        normalizeTitle(r.name).includes(q) ||
        r.codes.some((code) => code.includes(q))),
  );
  return (
    <div className="stack">
      <section className="catalog-tools stack">
        <div className="split wrap">
          <h3>
            {school.shortName} {school.features.campuses[0]}캠퍼스{" "}
            {school.links.bulletin}
          </h3>
          {picker ? (
            <button className="catalog-link" onClick={() => picker()}>
              과목 찾기로 돌아가기
            </button>
          ) : (
            <a className="catalog-link" href="#explore">
              수강 계획용 과목 보기 <ArrowRight />
            </a>
          )}
        </div>
        <div className="row wrap catalog-groups">
          {[true, false].map((scope) => (
            <button
              key={String(scope)}
              aria-pressed={liberal === scope}
              onClick={() => {
                toggle(scope);
                filter("");
                show(30);
              }}
            >
              {scope ? "교양 전체" : "전 학과 학정번호"}{" "}
              <span>
                {scope
                  ? edition.liberal.length
                  : Object.keys(edition.records).length.toLocaleString("ko")}
              </span>
            </button>
          ))}
        </div>
        <div className="row wrap filters">
          <select
            aria-label="대학요람 연도"
            value={year}
            onChange={(e) => {
              choose(Number(e.target.value));
              show(30);
            }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}학년도
              </option>
            ))}
          </select>
          {liberal && (
            <select
              aria-label="교양 영역 필터"
              value={area}
              onChange={(e) => {
                filter(e.target.value);
                show(30);
              }}
            >
              <option value="">모든 영역</option>
              {groups.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          )}
          <label className="search-field grow">
            <Search size={16} />
            <input
              type="search"
              aria-label="대학요람 검색"
              placeholder="과목명 또는 학정번호"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                show(30);
              }}
            />
          </label>
        </div>
        <small className="muted">
          {liberal
            ? "교양기초, 11개 교양 영역, RC교육과 자율선택을 포함하며 여러 영역에 걸친 과목은 영역마다 표시합니다."
            : "학정번호와 과목명이 모두 확인된 항목입니다. 번호 없는 교양은 교양 전체에서 찾으세요."}{" "}
          {portal && (
            <>
              실제 개설 학기와 분반은{" "}
              <a
                className="catalog-link"
                href={portal.url}
                target="_blank"
                rel="noreferrer"
              >
                {portal.name} <ExternalLink />
              </a>
              에서 확인하세요.
            </>
          )}
        </small>
      </section>
      <div className="split wrap">
        <b aria-live="polite">검색 결과 {rows.length.toLocaleString("ko")}건</b>
        {!picker && (
          <a className="catalog-link" href="#courses">
            이수 과목 입력 <ArrowRight />
          </a>
        )}
      </div>
      <section className="panel results">
        {rows.slice(0, limit).map(({ name, codes, credits, page, group }) => (
          <div key={liberal ? group + name : codes[0]} className="split result">
            <div>
              <h3>{name}</h3>
              <div className="catalog-meta">
                {group && <span className="catalog-announced">{group}</span>}
                <span>{codes.join(" · ") || "학정번호 미확인"}</span>
                {credits !== null && <span>{credits}학점</span>}
                <a
                  className="catalog-link"
                  target="_blank"
                  rel="noreferrer"
                  href={source(
                    year,
                    page,
                    liberal ? undefined : edition.records[codes[0]][3],
                  )}
                >
                  요람 PDF {page}쪽 <ExternalLink />
                </a>
              </div>
            </div>
            <button
              className="btn"
              aria-label={name + (picker ? " 계획에 선택" : " 이수 입력")}
              onClick={() => {
                const code = codes.length === 1 ? codes[0] : "";
                const known = catalog.find((c) => c.code === code);
                const row = blank();
                const course = {
                  ...row.course,
                  ...known,
                  name,
                  year,
                  term: "",
                  credits: credits ?? known?.credits ?? -1,
                  code,
                  level: Number(code[3] || 0) * 1000,
                  area: known?.area ?? areaFor(name, year, code),
                  category:
                    known && known.category !== "미분류"
                      ? known.category
                      : suggestedCategory(name, year, code),
                };
                if (picker) picker(course);
                else edit({ ...row, course });
              }}
            >
              {picker ? "선택" : "이수 입력"}
            </button>
          </div>
        ))}
        {!rows.length && (
          <p className="muted py-6">
            검색 결과가 없습니다.{" "}
            <button
              className="catalog-link"
              onClick={() => {
                search("");
                filter("");
                show(30);
              }}
            >
              필터 초기화
            </button>
          </p>
        )}
      </section>
      {selected && (
        <Editor
          profile={data.profile}
          mode="add"
          catalog={catalog}
          initial={[selected]}
          courses={data.courses}
          scale={data.profile.scale}
          close={() => edit(null)}
          commit={(courses) => {
            save({ ...data, courses }, "이수 과목을 저장했습니다.");
            edit(null);
          }}
        />
      )}
      {limit < rows.length && (
        <button className="btn" onClick={() => show(limit + 30)}>
          다음 {Math.min(30, rows.length - limit)}건 더 보기
        </button>
      )}
    </div>
  );
}
