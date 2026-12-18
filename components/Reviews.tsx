"use client";
import { useEffect, useState } from "react";
import { Gift, Star } from "lucide-react";
import { useAccess } from "@/lib/entitlement";
import {
  badgesFor,
  minReviews,
  readMyReview,
  reviewCode,
  saveMyReview,
  useReviewSummaries,
  useMyReviewCodes,
  trialCourses,
  trialDays,
  trialMinCourses,
  readTrialClaimed,
  claimTrial,
  type MyReview,
} from "@/lib/reviews";
import type { Course } from "@/lib/types";
import { normalCode } from "@/lib/import";
import { Button } from "./ui";
import "./reviews.css";

/** 꿀강·명강 chips and the average, once a course has enough reviews. */
export function ReviewBadges({ code }: { code: string }) {
  const id = normalCode(code);
  const summary = useReviewSummaries(reviewCode.test(id) ? [id] : [])(id);
  const badges = badgesFor(summary);
  if (!summary || summary.reviews < minReviews) return null;
  return (
    <span className="review-badges">
      {badges.map((b) => (
        <span key={b} className={"review-badge " + (b === "꿀강" ? "easy" : "great")}>
          {b}
        </span>
      ))}
      <span className="review-score" aria-label={"평점 " + summary.rating.toFixed(1) + ", 평가 " + summary.reviews + "개"}>
        <Star size={12} aria-hidden /> {summary.rating.toFixed(1)}
        <small>({summary.reviews})</small>
      </span>
    </span>
  );
}

const ratingWords = ["", "별로예요", "아쉬워요", "보통이에요", "좋아요", "최고예요"];

/** Totals for one course and, for a completed course, the member's own review. */
export function ReviewPanel({ code, taken }: { code: string; taken: boolean }) {
  const id = normalCode(code);
  const { account } = useAccess();
  const summary = useReviewSummaries(reviewCode.test(id) ? [id] : [])(id);
  const [mine, setMine] = useState<MyReview | null>(null);
  const [draft, setDraft] = useState<MyReview>({ rating: 0, easy: false, great: false });
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const canReview = account && taken;

  useEffect(() => {
    if (!canReview) return;
    let live = true;
    void readMyReview(id).then((r) => {
      if (!live || !r) return;
      setMine(r);
      setDraft(r);
    });
    return () => {
      live = false;
    };
  }, [canReview, id]);

  if (!reviewCode.test(id)) return null;
  const run = async (next: MyReview | null) => {
    setBusy(true);
    setStatus("");
    try {
      await saveMyReview(id, next);
      setMine(next);
      if (!next) setDraft({ rating: 0, easy: false, great: false });
      setStatus(next ? "평가를 저장했습니다." : "평가를 삭제했습니다.");
    } catch (e) {
      setStatus((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const share = (n: number) =>
    summary ? Math.round((n / summary.reviews) * 100) + "%" : "";

  return (
    <section className="stack review-panel">
      <h4>강의평</h4>
      {summary && summary.reviews >= minReviews ? (
        <div className="review-summary">
          <span className="review-average">
            <Star size={16} aria-hidden /> {summary.rating.toFixed(1)}
          </span>
          <span className="muted">평가 {summary.reviews}개</span>
          <span className="muted">꿀강 {share(summary.easy)}</span>
          <span className="muted">명강 {share(summary.great)}</span>
          <ReviewBadges code={id} />
        </div>
      ) : (
        <p className="muted">
          {summary?.reviews
            ? "평가 " + summary.reviews + "개 · "
            : "아직 평가가 없습니다. "}
          평가가 {minReviews}개 이상 모이면 평균과 꿀강·명강 표시가 나타납니다.
        </p>
      )}
      {!account ? (
        <p className="muted">로그인하면 이수한 과목을 평가할 수 있어요.</p>
      ) : !taken ? (
        <p className="muted">이수 과목에 있는 과목만 평가할 수 있어요.</p>
      ) : (
        <form
          className="stack review-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.rating) return setStatus("별점을 골라 주세요.");
            void run(draft);
          }}
        >
          <div className="review-stars" role="radiogroup" aria-label="별점">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={draft.rating === n}
                aria-label={n + "점 " + ratingWords[n]}
                className={n <= draft.rating ? "on" : ""}
                onClick={() => setDraft({ ...draft, rating: n })}
              >
                <Star size={22} aria-hidden />
              </button>
            ))}
            <small className="muted">{ratingWords[draft.rating]}</small>
          </div>
          <div className="row wrap review-tags">
            <label className="row">
              <input
                type="checkbox"
                checked={draft.easy}
                onChange={(e) => setDraft({ ...draft, easy: e.target.checked })}
              />
              꿀강이에요 <small className="muted">부담에 비해 학점이 잘 나와요</small>
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={draft.great}
                onChange={(e) => setDraft({ ...draft, great: e.target.checked })}
              />
              명강이에요 <small className="muted">배운 게 많아요</small>
            </label>
          </div>
          <div className="row wrap">
            <Button disabled={busy}>{mine ? "평가 수정" : "평가 남기기"}</Button>
            {mine && (
              <button
                type="button"
                className="catalog-link"
                disabled={busy}
                onClick={() => void run(null)}
              >
                평가 삭제
              </button>
            )}
          </div>
          <small className="muted">
            평가는 익명으로 과목별 합계에만 쓰이고, 누가 남겼는지는 다른 사람에게 보이지 않습니다.
          </small>
          {status && (
            <small role="status" className="review-status">
              {status}
            </small>
          )}
        </form>
      )}
    </section>
  );
}

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("ko-KR", { month: "long", day: "numeric" });

/**
 * Pro 7일 체험 offer on the courses page: review every course of the two most
 * recent regular semesters, then claim once per account.
 */
export function ReviewTrial({
  courses,
  review,
}: {
  courses: Course[];
  review: (c: Course) => void;
}) {
  const a = useAccess();
  const lifetime = a.tier === "pro" && a.sub?.plan === "lifetime";
  const on = a.enabled && a.account && !lifetime;
  const [claimed, setClaimed] = useState<boolean | null>(null);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const reviewed = useMyReviewCodes(on);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void readTrialClaimed().then((v) => live && setClaimed(v));
    return () => {
      live = false;
    };
  }, [on]);
  const needed = trialCourses(courses);
  if (done)
    return (
      <div className="panel review-trial" role="status">
        <Gift size={18} aria-hidden />
        <div>
          <strong>Pro 체험을 시작했어요</strong>
          <p className="muted">{done}까지 모든 Pro 기능을 쓸 수 있어요.</p>
        </div>
      </div>
    );
  if (!on || claimed !== false || !reviewed || needed.length < trialMinCourses)
    return null;
  const left = needed.filter((c) => !reviewed.has(c.code));
  const count = needed.length - left.length;
  const claim = async () => {
    setBusy(true);
    setError("");
    try {
      const end = await claimTrial();
      setDone(day(end));
      await a.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="panel review-trial" aria-labelledby="review-trial-title">
      <Gift size={18} aria-hidden />
      <div className="stack">
        <div className="split wrap">
          <strong id="review-trial-title">
            강의평 남기고 Pro {trialDays}일 체험
          </strong>
          <span className="muted">
            {count}/{needed.length} 평가
          </span>
        </div>
        <p className="muted">
          최근 두 학기 과목 {needed.length}개를 모두 평가하면{" "}
          {a.tier === "pro"
            ? `지금 이용 기간이 ${trialDays}일 늘어나요.`
            : `Pro를 ${trialDays}일 동안 쓸 수 있어요.`}{" "}
          계정당 한 번 받을 수 있어요.
        </p>
        <div
          className="review-trial-bar"
          role="progressbar"
          aria-label="평가한 과목"
          aria-valuemin={0}
          aria-valuemax={needed.length}
          aria-valuenow={count}
        >
          <span style={{ width: (count / needed.length) * 100 + "%" }} />
        </div>
        {left.length ? (
          <div className="row wrap review-trial-left">
            {left.map((c) => (
              <button
                key={c.code}
                type="button"
                className="review-trial-chip"
                onClick={() => review(c)}
              >
                <Star size={13} aria-hidden /> {c.name}
              </button>
            ))}
          </div>
        ) : (
          <div>
            <Button disabled={busy} onClick={() => void claim()}>
              Pro {trialDays}일 체험 받기
            </Button>
          </div>
        )}
        {error && (
          <small role="alert" className="danger">
            {error}
          </small>
        )}
      </div>
    </section>
  );
}
