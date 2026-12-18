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
  tierOf,
  type Subscription,
} from "../supabase/functions/_shared/billing";
import { billingEnabled, canUse, type Feature, type Tier } from "./access";
import type { Workspace } from "./storage";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const tossClientKey = process.env.NEXT_PUBLIC_TOSS_CLIENT_KEY;
const sdk = "https://js.tosspayments.com/v2/standard";

type Toss = (clientKey: string) => {
  payment(options: { customerKey: string }): {
    requestBillingAuth(options: {
      method: "CARD";
      successUrl: string;
      failUrl: string;
    }): Promise<void>;
  };
};

export type BillingResult = {
  kind: "pending" | "done" | "card" | "failed";
  detail: string;
};

// Plain-language reasons for common Toss card registration failures.
const tossReasons: Record<string, string> = {
  NOT_SUPPORTED_CARD_TYPE:
    "이 카드는 정기결제에 쓸 수 없어요. 다른 카드로 다시 시도해 주세요.",
  INVALID_CARD_NUMBER: "카드 번호를 다시 확인해 주세요.",
  INVALID_CARD_EXPIRATION: "카드 유효기간을 다시 확인해 주세요.",
  INVALID_BIRTH_DAY_FORMAT: "생년월일 6자리를 다시 확인해 주세요.",
  INVALID_CARD_PASSWORD: "카드 비밀번호 앞 2자리를 다시 확인해 주세요.",
  EXCEED_MAX_AUTH_COUNT:
    "카드 인증 횟수를 넘었어요. 잠시 후 다시 시도하거나 다른 카드를 써 주세요.",
  REJECT_CARD_COMPANY:
    "카드사에서 등록을 거절했어요. 다른 카드로 시도해 주세요.",
};

const price = Number(process.env.NEXT_PUBLIC_PRO_PRICE_KRW) || 0;

const failures: Record<number, string> = {
  412: "자동 결제 금액에 대한 동의가 필요해요. 안내를 확인하고 다시 시도해 주세요.",
  401: "다시 로그인한 뒤 시도해 주세요.",
  402: "카드 결제가 승인되지 않았습니다. 다른 카드로 다시 시도해 주세요.",
  403: "결제 요청 정보가 계정과 맞지 않습니다.",
  409: "이미 Pro를 이용 중입니다.",
  503: "결제 서비스가 아직 설정되지 않았습니다.",
};

async function billingAction(
  db: SupabaseClient,
  action: "checkout" | "confirm" | "cancel" | "resume" | "card",
  extra: Record<string, string | number | boolean> = {},
) {
  const { data } = await db.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error(failures[401]);
  const response = await fetch(url + "/functions/v1/gradpilot-billing", {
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
  const [card, setCard] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const confirming = useRef(false);

  const refresh = useCallback(async () => {
    if (!account) return setSub(null);
    const { data } = await db!
      .from("subscriptions")
      .select("status,current_period_end,cancel_at_period_end")
      .eq("user_id", w.userId!)
      .maybeSingle();
    setSub((data as Subscription | null) ?? null);
    if (data)
      billingAction(db!, "card")
        .then((r) =>
          setCard(
            typeof r.card !== "string"
              ? null
              : // Older rows hold the raw masked number only.
                /^[0-9*]+$/.test(r.card)
                ? "카드 ••••" + r.card.slice(-4)
                : r.card,
          ),
        )
        .catch(() => setCard(null));
  }, [account, db, w.userId]);

  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  // Toss redirects back to /?billing=success&customerKey=…&authKey=…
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
        setMessage("카드 등록을 취소했습니다.");
        return;
      }
      const reason = query.get("message")?.slice(0, 200);
      setResult({
        kind: "failed",
        detail:
          tossReasons[code] ??
          (reason || "카드를 등록하지 못했어요. 다시 시도해 주세요.") +
            (code ? " (" + code.slice(0, 60) + ")" : ""),
      });
      return;
    }
    setBusy(true);
    setResult({
      kind: "pending",
      detail: "카드를 등록하고 결제 정보를 확인하고 있어요.",
    });
    billingAction(db!, "confirm", {
      authKey: query.get("authKey") ?? "",
      customerKey: query.get("customerKey") ?? "",
    })
      .then(async (r) => {
        await refresh();
        setResult(
          r.mode === "card"
            ? {
                kind: "card",
                detail:
                  "앞으로 새로 등록한 카드로 자동 결제돼요. 자동 갱신도 켜져 있어요.",
              }
            : {
                kind: "done",
                detail:
                  "이제 모든 Pro 기능을 쓸 수 있어요. 해지는 계정 창에서 언제든 할 수 있어요.",
              },
        );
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
    /** Toss test keys: cards are registered but never actually charged. */
    testMode: !!tossClientKey?.startsWith("test_"),
    account,
    tier,
    sub,
    card,
    busy,
    message,
    can: (feature: Feature) => canUse(feature, tier),
    result,
    dismiss: () => setMessage(""),
    closeResult: () => setResult(null),
    /** agreed: the member ticked the recurring-payment consent for `price`. */
    subscribe: (agreed = false) =>
      run(async () => {
        if (!account || !tossClientKey) throw new Error(failures[503]);
        const { customerKey } = await billingAction(
          db!,
          "checkout",
          agreed ? { agreed: true, amount: price } : {},
        );
        const toss = await loadToss();
        await toss(tossClientKey)
          .payment({ customerKey: String(customerKey) })
          .requestBillingAuth({
            method: "CARD",
            successUrl: location.origin + "/?billing=success",
            failUrl: location.origin + "/?billing=fail",
          });
      }),
    cancel: () =>
      run(async () => {
        await billingAction(db!, "cancel");
        await refresh();
        setMessage("구독을 해지했어요. 남은 기간에는 Pro를 계속 쓸 수 있어요.");
      }),
    resume: () =>
      run(async () => {
        // The confirmation box shows the amount, card and date first.
        await billingAction(db!, "resume", { agreed: true, amount: price });
        await refresh();
        setMessage("해지를 취소했어요. 다음 결제일에 자동으로 갱신돼요.");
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
  card: null,
  busy: false,
  message: "",
  can: () => true,
  result: null,
  dismiss: () => {},
  closeResult: () => {},
  subscribe: async (_agreed?: boolean) => {},
  cancel: async () => {},
  resume: async () => {},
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
