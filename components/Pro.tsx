"use client";

import { useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import { featureNames, features, type Feature } from "@/lib/access";
import { useAccess, type Entitlement } from "@/lib/entitlement";
import { Modal } from "./ui";

const proFeatures = (Object.keys(features) as Feature[]).filter(
  (f) => features[f] === "pro",
);
const price = Number(process.env.NEXT_PUBLIC_PRO_PRICE_KRW) || 0;
const date = (iso: string) =>
  new Date(iso).toLocaleDateString("ko-KR", { dateStyle: "long" });

export function ProTag() {
  return (
    <span className="pro-tag" aria-label="Pro 기능">
      Pro
    </span>
  );
}

export function ProLocked({ feature }: { feature: Feature }) {
  const access = useAccess();
  return (
    <section className="panel pro-locked stack">
      <Lock size={20} aria-hidden />
      <h2>{featureNames[feature]}은 Pro 기능입니다</h2>
      <p className="muted">
        Pro를 구독하면 {proFeatures.map((f) => featureNames[f]).join(", ")}을
        사용할 수 있습니다.
      </p>
      <button className="btn primary" onClick={access.upsell}>
        요금제 보기
      </button>
    </section>
  );
}

/** Plan section of the account dialog. */
export function PlanPanel() {
  const a = useAccess();
  // Re-enabling renewal (same or new card) is shown with amount first.
  const [keep, setKeep] = useState<"" | "same" | "new">("");
  const [agreed, setAgreed] = useState(false);
  if (!a.enabled) return null;
  const sub = a.sub;
  const pro = a.tier === "pro";
  return (
    <section className="stack pro-plan" aria-labelledby="pro-plan-title">
      <div className="split">
        <h3 id="pro-plan-title">요금제</h3>
        <span className={"pro-tag" + (pro ? "" : " free")}>
          {!pro
            ? "Free"
            : sub?.status === "past_due"
              ? "Pro · 결제 실패"
              : sub?.cancel_at_period_end
                ? "Pro · 해지 예정"
                : "Pro"}
        </span>
      </div>
      {a.testMode && (
        <p className="pro-test" role="note">
          테스트 결제 모드예요. 카드를 등록해도 실제로 청구되지 않아요.
        </p>
      )}
      {pro && sub ? (
        <>
          <p className="muted">
            {sub.status === "past_due"
              ? "이번 달 결제가 실패했어요. 3일 안에 카드를 다시 등록하지 않으면 Free로 바뀌어요."
              : sub.cancel_at_period_end
                ? "구독을 해지했어요. " +
                  date(sub.current_period_end) +
                  "까지는 Pro 기능을 그대로 쓸 수 있고, 그 뒤 Free로 바뀌며 더 이상 결제되지 않아요."
                : "다음 결제일 " +
                  date(sub.current_period_end) +
                  (price ? ` · 월 ${price.toLocaleString("ko-KR")}원` : "")}
          </p>
          <p className="pro-card">
            결제 카드 <b>{a.card ?? "확인 중"}</b>
          </p>
          {keep ? (
            <div className="pro-confirm stack">
              <p>
                {date(sub.current_period_end)}부터 매달
                {price ? ` ${price.toLocaleString("ko-KR")}원이` : ""}{" "}
                {keep === "new"
                  ? "새로 등록하는 카드"
                  : (a.card ?? "등록한 카드")}
                로 자동 결제돼요. 언제든 이 화면에서 해지할 수 있어요.
              </p>
              <div className="row wrap">
                <button
                  className="btn primary"
                  disabled={a.busy}
                  onClick={() => {
                    setKeep("");
                    void (keep === "new" ? a.subscribe(true) : a.resume());
                  }}
                >
                  {keep === "new"
                    ? "동의하고 새 카드 등록"
                    : "동의하고 구독 유지"}
                </button>
                <button className="btn" onClick={() => setKeep("")}>
                  취소
                </button>
              </div>
            </div>
          ) : (
            <div className="row wrap">
              {sub.status === "past_due" ? (
                <button
                  className="btn primary"
                  disabled={a.busy}
                  onClick={() => a.subscribe()}
                >
                  다른 카드로 결제
                </button>
              ) : sub.cancel_at_period_end ? (
                <>
                  <button
                    className="btn primary"
                    disabled={a.busy}
                    onClick={() => setKeep("same")}
                  >
                    이 카드로 구독 유지
                  </button>
                  <button
                    className="btn"
                    disabled={a.busy}
                    onClick={() => setKeep("new")}
                  >
                    다른 카드로 변경
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn"
                    disabled={a.busy}
                    onClick={() => a.subscribe()}
                  >
                    카드 변경
                  </button>
                  <button
                    className="btn"
                    disabled={a.busy}
                    onClick={() => {
                      if (
                        confirm(
                          "Pro 구독을 해지할까요? " +
                            date(sub.current_period_end) +
                            "까지는 계속 쓸 수 있어요.",
                        )
                      )
                        void a.cancel();
                    }}
                  >
                    구독 해지
                  </button>
                </>
              )}
            </div>
          )}
        </>
      ) : (
        <>
          <p className="muted">
            Pro: {proFeatures.map((f) => featureNames[f]).join(", ")}
            {price
              ? ` · 월 ${price.toLocaleString("ko-KR")}원, 언제든 해지`
              : ""}
          </p>
          {a.account ? (
            <>
              <label className="pro-consent">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                />
                <span>
                  {price
                    ? `매월 ${price.toLocaleString("ko-KR")}원(부가세 포함)이`
                    : "구독 요금이"}{" "}
                  등록한 카드로 자동 결제되며, 언제든 계정 화면에서 해지할 수
                  있습니다.{" "}
                  <a href="/terms" target="_blank" rel="noreferrer">
                    이용약관
                  </a>
                  과{" "}
                  <a href="/privacy" target="_blank" rel="noreferrer">
                    개인정보처리방침
                  </a>
                  에 동의합니다.
                </span>
              </label>
              <button
                className="btn primary"
                disabled={a.busy || !a.available || !agreed}
                onClick={() => a.subscribe(true)}
              >
                <Sparkles size={16} aria-hidden />
                {a.available ? "동의하고 Pro 구독하기" : "결제 준비 중"}
              </button>
            </>
          ) : (
            <p className="muted">로그인한 계정에서 구독할 수 있습니다.</p>
          )}
        </>
      )}
      {a.message && (
        <p className="muted" role="status">
          {a.message}
        </p>
      )}
    </section>
  );
}

const resultTitles = {
  pending: "결제 확인 중",
  done: "Pro 구독을 시작했어요",
  card: "결제 카드를 바꿨어요",
  failed: "카드 등록에 실패했어요",
} as const;

/** Shown right after Toss sends the user back, success or failure. */
export function BillingResultDialog({ e }: { e: Entitlement }) {
  const r = e.result!;
  const close = r.kind === "pending" ? () => {} : e.closeResult;
  return (
    <Modal title={resultTitles[r.kind]} close={close}>
      <div className="stack pro-result">
        <p role="status">{r.detail}</p>
        <div className="row wrap">
          {r.kind === "failed" && (
            <button
              className="btn primary"
              disabled={e.busy}
              onClick={() => {
                e.closeResult();
                void e.subscribe(true);
              }}
            >
              다른 카드로 다시 시도
            </button>
          )}
          {r.kind !== "pending" && (
            <button
              className={"btn" + (r.kind === "failed" ? "" : " primary")}
              onClick={e.closeResult}
            >
              {r.kind === "failed" ? "닫기" : "확인"}
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
