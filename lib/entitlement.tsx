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

const failures: Record<number, string> = {
  401: "다시 로그인한 뒤 시도해 주세요.",
  402: "카드 결제가 승인되지 않았습니다. 다른 카드로 다시 시도해 주세요.",
  403: "결제 요청 정보가 계정과 맞지 않습니다.",
  409: "이미 Pro를 이용 중입니다.",
  503: "결제 서비스가 아직 설정되지 않았습니다.",
};

async function billingAction(
  db: SupabaseClient,
  action: "checkout" | "confirm" | "cancel" | "resume" | "card",
  extra: Record<string, string> = {},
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
      // Toss appends code and message to failUrl.
      const code = query.get("code");
      const reason = query.get("message");
      setMessage(
        code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL"
          ? "카드 등록을 취소했습니다."
          : "카드 등록에 실패했습니다." +
              (reason ? " " + reason.slice(0, 200) : "") +
              (code ? " (" + code.slice(0, 60) + ")" : ""),
      );
      return;
    }
    setBusy(true);
    billingAction(db!, "confirm", {
      authKey: query.get("authKey") ?? "",
      customerKey: query.get("customerKey") ?? "",
    })
      .then(() => {
        setMessage("Pro 구독을 시작했습니다.");
        return refresh();
      })
      .catch((error: Error) => setMessage(error.message))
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
    account,
    tier,
    sub,
    busy,
    message,
    can: (feature: Feature) => canUse(feature, tier),
    dismiss: () => setMessage(""),
    subscribe: () =>
      run(async () => {
        if (!account || !tossClientKey) throw new Error(failures[503]);
        const { customerKey } = await billingAction(db!, "checkout");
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
        setMessage("현재 기간이 끝나면 Free로 전환됩니다.");
      }),
    resume: () =>
      run(async () => {
        await billingAction(db!, "resume");
        await refresh();
        setMessage("자동 갱신을 다시 켰습니다.");
      }),
  };
}

export type Entitlement = ReturnType<typeof useEntitlement>;

const open: Entitlement = {
  enabled: false,
  available: false,
  account: false,
  tier: "free",
  sub: null,
  busy: false,
  message: "",
  can: () => true,
  dismiss: () => {},
  subscribe: async () => {},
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
