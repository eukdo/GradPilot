"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  passes,
  tierOf,
  type Pass,
  type Subscription,
} from "../supabase/functions/_shared/billing";
import { billingEnabled, canUse, type Feature, type Tier } from "./access";
import type { Workspace } from "./storage";
import type { ProRequest } from "./server/pro";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const tossClientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;
const sdk = "https://js.tosspayments.com/v2/standard";

type Toss = (clientKey: string) => {
  payment(options: { customerKey: string }): {
    requestPayment(options: {
      method: "CARD";
      amount: { currency: "KRW"; value: number };
      orderId: string;
      orderName: string;
      successUrl: string;
      failUrl: string;
    }): Promise<void>;
  };
};

export type BillingResult = {
  kind: "pending" | "done" | "failed";
  detail: string;
};

// Plain-language reasons for common Toss payment failures.
const tossReasons: Record<string, string> = {
  NOT_SUPPORTED_CARD_TYPE:
    "이 카드로는 결제할 수 없어요. 다른 카드로 다시 시도해 주세요.",
  INVALID_CARD_NUMBER: "카드 번호를 다시 확인해 주세요.",
  INVALID_CARD_EXPIRATION: "카드 유효기간을 다시 확인해 주세요.",
  INVALID_BIRTH_DAY_FORMAT: "생년월일 6자리를 다시 확인해 주세요.",
  INVALID_CARD_PASSWORD: "카드 비밀번호 앞 2자리를 다시 확인해 주세요.",
  EXCEED_MAX_AUTH_COUNT:
    "카드 인증 횟수를 넘었어요. 잠시 후 다시 시도하거나 다른 카드를 써 주세요.",
  REJECT_CARD_COMPANY:
    "카드사에서 결제를 거절했어요. 다른 카드로 시도해 주세요.",
  REJECT_CARD_PAYMENT: "카드 한도나 잔액을 확인하고 다시 시도해 주세요.",
  EXCEED_MAX_DAILY_PAYMENT_COUNT:
    "오늘 결제 가능 횟수를 넘었어요. 내일 다시 시도해 주세요.",
};

const failures: Record<number, string> = {
  412: "결제 전 안내에 동의가 필요해요. 내용을 확인하고 다시 시도해 주세요.",
  401: "다시 로그인한 뒤 시도해 주세요.",
  402: "카드 결제가 승인되지 않았습니다. 다른 카드로 다시 시도해 주세요.",
  403: "결제 요청 정보가 주문과 맞지 않습니다.",
  409: "이미 처리된 주문이거나 평생 이용권을 쓰고 있어요.",
  503: "결제 서비스가 아직 설정되지 않았습니다.",
};

async function billingAction(
  db: SupabaseClient,
  action: "checkout" | "confirm",
  extra: Record<string, string | number | boolean> = {},
) {
  const { data } = await db.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error(failures[401]);
  const response = await fetch(url + "/functions/v1/makhakgi-billing", {
    method: "POST",
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      apikey: publicKey!,
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify({ action, ...extra }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code =
      typeof json.code === "string" ? " (" + json.code.slice(0, 60) + ")" : "";
    throw new Error(
      (failures[response.status] ??
        "결제 서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.") + code,
    );
  }
  return json as Record<string, unknown>;
}

/**
 * Runs a Pro computation on the server (app/api/pro). The server checks the
 * pass itself, so unlocking the screen in the browser does not unlock these.
 */
export type ProCall = <T = unknown>(body: ProRequest) => Promise<T>;
async function callPro(db: SupabaseClient | undefined, body: ProRequest) {
  const token = db
    ? (await db.auth.getSession()).data.session?.access_token
    : undefined;
  const response = await fetch("/api/pro", {
    method: "POST",
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error("서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.");
  });
  if (!response.ok) {
    const json = await response.json().catch(() => ({}));
    throw new Error(
      typeof json.error === "string"
        ? json.error.slice(0, 300)
        : "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.",
    );
  }
  return response;
}
const proJson =
  (db?: SupabaseClient): ProCall =>
  async <T,>(body: ProRequest) =>
    (await (await callPro(db, body)).json()) as T;
const proBlob = (db?: SupabaseClient) => async (body: ProRequest) =>
  (await callPro(db, body)).blob();

let loading: Promise<Toss> | undefined;
function loadToss() {
  return (loading ??= new Promise<Toss>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = sdk;
    script.async = true;
    script.onload = () => {
      const toss = (window as unknown as { TossPayments?: Toss }).TossPayments;
      if (toss) resolve(toss);
      else reject(new Error());
    };
    script.onerror = () => {
      loading = undefined;
      reject(new Error("결제창을 불러오지 못했습니다."));
    };
    document.head.append(script);
  }));
}

/** Reads the signed-in user's subscription (RLS: own row, read-only). */
export function useEntitlement(w: Workspace) {
  const db = w.client;
  const account = w.mode === "account" && !!db && !!w.userId;
  const [sub, setSub] = useState<Subscription | null>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<BillingResult | null>(null);
  const [busy, setBusy] = useState(false);
  const confirming = useRef(false);

  const refresh = useCallback(async () => {
    if (!account) return setSub(null);
    const { data } = await db!
      .from("subscriptions")
      .select("plan,status,current_period_end,cancel_at_period_end")
      .eq("user_id", w.userId!)
      .maybeSingle();
    setSub((data as Subscription | null) ?? null);
  }, [account, db, w.userId]);

  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  // Toss redirects back to /?billing=success&paymentKey=…&orderId=…&amount=…
  useEffect(() => {
    if (!account || confirming.current) return;
    const query = new URLSearchParams(location.search);
    const state = query.get("billing");
    if (!state) return;
    confirming.current = true;
    history.replaceState(null, "", "/" + location.hash);
    if (state !== "success") {
      // Toss closes its window and appends code and message to failUrl.
      const code = query.get("code") ?? "";
      if (code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL") {
        setMessage("결제를 취소했습니다.");
        return;
      }
      const reason = query.get("message")?.slice(0, 200);
      setResult({
        kind: "failed",
        detail:
          tossReasons[code] ??
          (reason || "결제하지 못했어요. 다시 시도해 주세요.") +
            (code ? " (" + code.slice(0, 60) + ")" : ""),
      });
      return;
    }
    setBusy(true);
    setResult({
      kind: "pending",
      detail: "결제를 확인하고 있어요. 창을 닫지 말아 주세요.",
    });
    billingAction(db!, "confirm", {
      paymentKey: query.get("paymentKey") ?? "",
      orderId: query.get("orderId") ?? "",
      amount: Number(query.get("amount")),
    })
      .then(async (r) => {
        await refresh();
        setResult({
          kind: "done",
          detail:
            typeof r.end === "string"
              ? new Date(r.end).toLocaleDateString("ko-KR", {
                  dateStyle: "long",
                }) +
                "까지 모든 Pro 기능을 쓸 수 있어요. 자동으로 결제되지 않아요."
              : "이제 모든 Pro 기능을 계속 쓸 수 있어요.",
        });
      })
      .catch((error: Error) =>
        setResult({ kind: "failed", detail: error.message }),
      )
      .finally(() => setBusy(false));
  }, [account, db, refresh]);

  const tier: Tier = tierOf(sub);
  const run = async (task: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "요청에 실패했습니다.",
      );
    } finally {
      setBusy(false);
    }
  };

  return {
    enabled: billingEnabled,
    available: billingEnabled && !!tossClientKey && !!url,
    /** Toss test keys: payments go through but are never actually charged. */
    testMode: !!tossClientKey?.startsWith("test_"),
    account,
    tier,
    sub,
    refresh,
    busy,
    message,
    can: (feature: Feature) => canUse(feature, tier),
    pro: proJson(db ?? undefined),
    proFile: proBlob(db ?? undefined),
    result,
    dismiss: () => setMessage(""),
    closeResult: () => setResult(null),
    /** Pays once for a pass. The member ticked the checkout notice first. */
    buy: (plan: Pass) =>
      run(async () => {
        if (!account || !tossClientKey) throw new Error(failures[503]);
        const order = await billingAction(db!, "checkout", {
          plan,
          agreed: true,
          amount: passes[plan].price,
        });
        const toss = await loadToss();
        await toss(tossClientKey)
          .payment({ customerKey: String(order.customerKey) })
          .requestPayment({
            method: "CARD",
            amount: { currency: "KRW", value: Number(order.amount) },
            orderId: String(order.orderId),
            orderName: String(order.orderName),
            successUrl: location.origin + "/?billing=success",
            failUrl: location.origin + "/?billing=fail",
          });
      }),
  };
}

export type Entitlement = ReturnType<typeof useEntitlement>;

const open: Entitlement = {
  enabled: false,
  available: false,
  testMode: false,
  account: false,
  tier: "free",
  sub: null,
  refresh: async () => {},
  busy: false,
  message: "",
  can: () => true,
  pro: proJson(),
  proFile: proBlob(),
  result: null,
  dismiss: () => {},
  closeResult: () => {},
  buy: async (_plan: Pass) => {},
};
const Context = createContext<Entitlement>(open);

export function EntitlementProvider({
  value,
  children,
}: {
  value: Entitlement;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccess() {
  const value = useContext(Context);
  return {
    ...value,
    /** Opens the plan section in the account dialog. */
    upsell: () => {
      location.hash = "login";
    },
  };
}
