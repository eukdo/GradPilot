"use client";
import { useEffect, useState } from "react";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import { NoticeError, dday, shortDate } from "@/components/Campus";
import { useNotices } from "@/lib/use-notices";
import { nextDeadline, seoulToday, type Notice } from "@/lib/notices";
import {
  TRAITS,
  careerFit,
  careerKind,
  careerRelevant,
  isCareer,
  isScholarship,
  meFrom,
  scholarshipFit,
  type CareerKind,
  type Fit,
  type Trait,
} from "@/lib/opportunities";
import { EE_BOARDS, EE_ORIGIN } from "@/lib/boards";
import type { Data } from "@/lib/types";
import "./graduation.css";

const KEY = "makhakgi.opportunities";

/** 내가 해당하는 특별 대상. 이 기기에만 저장한다. */
function useTraits() {
  const [traits, setTraits] = useState<Trait[]>([]);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (Array.isArray(saved?.traits))
        setTraits(
          saved.traits.filter((t: string) => TRAITS.some((x) => x.id === t)),
        );
    } catch {}
  }, []);
  const toggle = (t: Trait) =>
    setTraits((cur) => {
      const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t];
      try {
        localStorage.setItem(KEY, JSON.stringify({ traits: next }));
      } catch {}
      return next;
    });
  return [traits, toggle] as const;
}

function TraitPicker({
  traits,
  toggle,
}: {
  traits: Trait[];
  toggle: (t: Trait) => void;
}) {
  return (
    <details className="trait-picker">
      <summary>
        내 해당 사항{" "}
        <span className="muted">
          {traits.length
            ? TRAITS.filter((t) => traits.includes(t.id))
                .map((t) => t.label)
                .join(", ")
            : "없음"}
        </span>
      </summary>
      <p className="muted small">
        켜지 않은 대상 전용 공지(예: 북한이탈주민 대학생 장학금)는 장학·취업 모두에서
        숨겨요. 해당되는 게 있으면 켜 두세요. 이 기기에만 저장돼요.
      </p>
      <div className="chips">
        {TRAITS.map((t) => (
          <button
            key={t.id}
            aria-pressed={traits.includes(t.id)}
            onClick={() => toggle(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
    </details>
  );
}

const byDeadline = (today: string) => (a: Notice, b: Notice) => {
  const x = nextDeadline(a, today)?.left ?? 999,
    y = nextDeadline(b, today)?.left ?? 999;
  return x - y || b.published.localeCompare(a.published);
};

function Row({ n, tags }: { n: Notice; tags: string[] }) {
  const next = nextDeadline(n);
  return (
    <li>
      <a href={n.url} target="_blank" rel="noreferrer" className="notice-row">
        <span className="notice-main">
          <b>{n.title}</b>
          <small>
            {n.publisher} · {n.published.slice(5, 10).replace("-", ".")}
            {next && " · " + shortDate(next.date) + " 마감"}
            {tags.map((t) => (
              <i key={t} className="topic">
                {t}
              </i>
            ))}
          </small>
        </span>
        {next && (
          <span className={"dday" + (next.left <= 3 ? " soon" : "")}>
            {dday(next.left)}
          </span>
        )}
      </a>
    </li>
  );
}

/** 장학금(내 학적 기준 필터)과 취업·진로 공지. */
export function Opportunities({ data }: { data: Data }) {
  const { notices, loading, error, failed, refresh } = useNotices();
  const [tab, setTab] = useState<"장학" | "취업">("장학"),
    [showAll, setShowAll] = useState(false),
    [kind, setKind] = useState<CareerKind | "">("");
  const today = seoulToday();
  const [traits, toggle] = useTraits();
  const me = { ...meFrom(data.profile), traits };
  // 마감이 지난 공지는 뒤로 보내지 않고 숨긴다(마감일을 찾은 경우만).
  const open = (n: Notice) =>
    !n.dates.some((d) => d.kind === "마감") || !!nextDeadline(n, today);

  const scholarships = notices
    .filter(isScholarship)
    .filter(open)
    .map((n) => ({ n, v: scholarshipFit(n, me) }));
  const order: Record<Fit, number> = { 맞음: 0, "확인 필요": 1, 제외: 2 };
  const shownS = scholarships
    .filter((x) => showAll || x.v.fit !== "제외")
    .sort(
      (a, b) => order[a.v.fit] - order[b.v.fit] || byDeadline(today)(a.n, b.n),
    );
  const hidden = scholarships.filter((x) => x.v.fit === "제외").length;

  const careers = notices
    .filter(isCareer)
    .filter(open)
    .map((n) => ({
      n,
      k: careerKind(n),
      r: careerRelevant(n),
      v: careerFit(n, me),
    }));
  const hiddenC = careers.filter((c) => c.v.fit === "제외").length;
  const fitC = careers.filter((c) => showAll || c.v.fit !== "제외");
  const kinds = (["인턴", "채용", "설명회·상담", "교육·프로그램"] as const).map(
    (k) => [k, fitC.filter((c) => c.k === k).length] as const,
  );
  const shownC = fitC
    .filter((c) => !kind || c.k === kind)
    .sort(
      (a, b) =>
        order[a.v.fit] - order[b.v.fit] ||
        b.r - a.r ||
        byDeadline(today)(a.n, b.n),
    );
  const toggleAll = (count: number) =>
    !!count && (
      <button className="btn mt-3" onClick={() => setShowAll(!showAll)}>
        {showAll
          ? "조건 안 맞는 공지 숨기기"
          : `조건 안 맞는 공지 ${count}개 보기`}
      </button>
    );

  return (
    <div className="notices-page">
      <div className="row wrap split">
        <div className="chips" aria-label="장학·취업">
          {(["장학", "취업"] as const).map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t === "장학"
                ? `장학금 ${scholarships.length - hidden}`
                : `취업·진로 ${careers.length - hiddenC}`}
            </button>
          ))}
        </div>
        <button
          className="icon-btn"
          aria-label="새로고침"
          disabled={loading}
          onClick={() => refresh(true)}
        >
          <RefreshCw size={16} className={loading ? "spin" : ""} />
        </button>
      </div>
      {error && !notices.length && (
        <NoticeError error={error} retry={() => refresh(true)} />
      )}
      {!!failed?.length && (
        <p className="hint warning small" role="status">
          {EE_BOARDS.filter((b) => failed.includes(b.id))
            .map((b) => b.label)
            .join(", ")}
          을 지금 읽지 못해서 학교 전체 공지만 보여요.
        </p>
      )}

      <TraitPicker traits={traits} toggle={toggle} />

      {tab === "장학" ? (
        <section className="panel">
          <div className="split wrap notices-tools">
            <h2>장학금</h2>
            <span className="muted small">
              {me.department} · {me.admission % 100}학번 · {me.grade}학년
              {me.graduating && " · 졸업 예정"} 기준
            </span>
          </div>
          <p className="muted small">
            제목과 본문 앞부분으로 대상(캠퍼스, 학년, 대학원, 졸업 예정자 제외,
            북한이탈주민·다문화 같은 특별 대상 등)을 걸렀어요. 성적·소득 기준은 원문에서 확인하세요.
          </p>
          {shownS.length ? (
            <ul className="notice-list">
              {shownS.map(({ n, v }) => (
                <Row
                  key={n.id}
                  n={n}
                  tags={[
                    v.fit === "맞음" ? "내 조건" : v.fit,
                    ...v.reasons,
                  ].slice(0, 4)}
                />
              ))}
            </ul>
          ) : (
            <p className="muted">
              {loading
                ? "불러오는 중…"
                : "지금 신청할 수 있는 장학 공지가 없어요."}
            </p>
          )}
          {toggleAll(hidden)}
        </section>
      ) : (
        <section className="panel">
          <div className="split wrap notices-tools">
            <h2>취업·진로</h2>
            <a
              className="more-link"
              href={EE_ORIGIN + "/ee/community/career_notice.do"}
              target="_blank"
              rel="noreferrer"
            >
              학부 채용정보 게시판 <ArrowUpRight size={14} />
            </a>
          </div>
          <p className="muted small">
            전기전자공학부 채용정보·학사공지와 학교 공지에서 채용, 인턴,
            설명회를 모았어요. 학과 게시판 글이 먼저 나와요. 경력직·고졸·대학원생
            전용과 특별 대상 전용 공고는 숨겨요.
          </p>
          <div className="chips notice-filters">
            <button aria-pressed={!kind} onClick={() => setKind("")}>
              전체
            </button>
            {kinds.map(([k, count]) => (
              <button
                key={k}
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
              >
                {k} {count}
              </button>
            ))}
          </div>
          {shownC.length ? (
            <ul className="notice-list">
              {shownC.map(({ n, k, r, v }) => (
                <Row
                  key={n.id}
                  n={n}
                  tags={[
                    ...(v.fit === "맞음" ? [] : [v.fit]),
                    k,
                    ...(r === 2 ? ["학부"] : r === 1 ? ["이공계"] : []),
                    ...v.reasons,
                  ].slice(0, 4)}
                />
              ))}
            </ul>
          ) : (
            <p className="muted">
              {loading ? "불러오는 중…" : "조건에 맞는 공지가 없어요."}
            </p>
          )}
          {toggleAll(hiddenC)}
        </section>
      )}
    </div>
  );
}
