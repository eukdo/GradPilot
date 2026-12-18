"use client";

import { useEffect, useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import { featureNames, features, type Feature } from "@/lib/access";
import { useAccess, type Entitlement } from "@/lib/entitlement";
import {
  passes,
  type Pass,
} from "@/supabase/functions/_shared/billing";
import { Modal } from "./ui";
import { readTrialClaimed, trialDays } from "@/lib/reviews";

const proFeatures = (Object.keys(features) as Feature[]).filter(
  (f) => features[f] === "pro",
);
const won = (n: number) => n.toLocaleString("ko-KR") + "원";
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
        Pro 이용권이 있으면{" "}
        {proFeatures.map((f) => featureNames[f]).join(", ")}을 사용할 수
        있습니다. 학기 이용권 {won(passes.semester.price)}, 평생 이용권{" "}
        {won(passes.lifetime.price)}이에요.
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
  const [choice, setChoice] = useState<Pass>("semester");
  const [agreed, setAgreed] = useState(false);
  const [trialOpen, setTrialOpen] = useState(false);
  const offer = a.enabled && a.account && a.tier === "free";
  useEffect(() => {
    if (!offer) return;
    let live = true;
    void readTrialClaimed().then((v) => live && setTrialOpen(!v));
    return () => {
      live = false;
    };
  }, [offer]);
  if (!a.enabled) return null;
  const sub = a.sub;
  const pro = a.tier === "pro";
  const lifetime = pro && sub?.plan === "lifetime";
  const end = pro && sub?.current_period_end ? date(sub.current_period_end) : "";
  const pass = passes[choice];
  return (
    <section className="stack pro-plan" aria-labelledby="pro-plan-title">
      <div className="split">
        <h3 id="pro-plan-title">요금제</h3>
        <span className={"pro-tag" + (pro ? "" : " free")}>
          {!pro
            ? "Free"
            : sub?.plan === "lifetime"
              ? "평생 이용권"
              : sub?.plan === "semester"
                ? "학기 이용권"
                : sub?.plan === "trial"
                  ? "Pro 체험"
                  : "Pro"}
        </span>
      </div>
      {a.testMode && (
        <p className="pro-test" role="note">
          테스트 결제 모드예요. 결제해도 실제로 청구되지 않아요.
        </p>
      )}
      <p className="muted">
        {lifetime
          ? "기간 제한 없이 모든 Pro 기능을 쓸 수 있어요."
          : pro && sub?.plan === "pro"
            ? `기존 월 구독은 ${end}까지 쓸 수 있고, 더 이상 자동 결제되지 않아요.`
            : pro
              ? `${end}까지 모든 Pro 기능을 쓸 수 있어요. 자동으로 결제되지 않아요.`
              : "Pro: " +
                proFeatures.map((f) => featureNames[f]).join(", ") +
                ". 한 번 결제하고, 자동 결제는 없어요."}
      </p>
      {offer && trialOpen && (
        <p className="pro-test" role="note">
          이수 과목 화면에서 최근 두 학기 과목을 모두 평가하면 Pro를{" "}
          {trialDays}일 무료로 써 볼 수 있어요. 계정당 한 번이에요.
        </p>
      )}
      {lifetime ? null : a.account ? (
        <>
          <div className="pro-options" role="radiogroup" aria-label="이용권">
            {(Object.keys(passes) as Pass[]).map((key) => (
              <label
                key={key}
                className={"pro-option" + (choice === key ? " on" : "")}
              >
                <input
                  type="radio"
                  name="pro-pass"
                  checked={choice === key}
                  onChange={() => setChoice(key)}
                />
                <span className="pro-option-name">{passes[key].name}</span>
                <b>{won(passes[key].price)}</b>
                <span className="muted">
                  {key === "lifetime"
                    ? "한 번 결제로 계속 이용"
                    : pro
                      ? "지금 기간이 끝난 뒤 6개월 연장"
                      : "결제한 날부터 6개월"}
                </span>
              </label>
            ))}
          </div>
          <label className="pro-consent">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>
              {pass.name} {won(pass.price)}(부가세 포함)을 한 번 결제하며
              자동으로 결제되지 않습니다. 결제 후 7일 안에 Pro 기능을 쓰지
              않았다면 전액 환불받을 수 있고, Pro 기능을 쓰기 시작하면
              청약철회가 제한됩니다.{" "}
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
            onClick={() => a.buy(choice)}
          >
            <Sparkles size={16} aria-hidden />
            {a.available ? `동의하고 ${won(pass.price)} 결제` : "결제 준비 중"}
          </button>
        </>
      ) : (
        <p className="muted">로그인한 계정에서 이용권을 살 수 있습니다.</p>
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
  done: "Pro 이용권을 시작했어요",
  failed: "결제하지 못했어요",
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
                location.hash = "login";
              }}
            >
              다시 시도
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
