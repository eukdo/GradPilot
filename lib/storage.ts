"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { emptyData } from "./initial";
import type { Data } from "./types";
import {
  legacyKey,
  localKey,
  normalize,
  readLocal,
  writeLocal,
  type LocalMode,
} from "./cloudData";
import { accountRemote, Sync, syncLabel, type SyncState } from "./cloudSync";
import { checkPassword, idDomain, loginAddress } from "./accountId";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const idAccounts = process.env.NEXT_PUBLIC_ACCOUNT_IDS === "1";

async function accountAction(
  action: "register" | "delete",
  id: string,
  password: string,
  token?: string,
) {
  const response = await fetch(url + "/functions/v1/makhakgi-account", {
    method: "POST",
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      apikey: publicKey!,
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ action, id, password }),
  });
  if (!response.ok)
    throw new Error(
      response.status === 429
        ? "가입 요청이 많습니다. 15분 후 다시 시도하세요."
        : response.status === 409
          ? "사용 중인 아이디입니다. 다른 아이디를 선택하세요."
          : response.status === 401
            ? "현재 비밀번호와 로그인 상태를 확인해 주세요."
            : response.status === 400
              ? "아이디 또는 비밀번호 조건을 확인해 주세요."
              : "계정 서비스에 연결하지 못했습니다. 잠시 후 다시 시도하세요.",
    );
}

let client: Promise<SupabaseClient> | undefined;
function connect() {
  return (client ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(url!, publicKey!, { auth: { flowType: "pkce" } }),
  ));
}

/** The shared client, or null when the app runs without Supabase. */
export function cloudClient() {
  return url && publicKey ? connect() : null;
}

// Supabase keeps the session under sb-<project>-auth-token. Reading the key is
// synchronous, so pages can hide themselves before the client loads.
export function mayHaveSession() {
  if (!url || !publicKey) return false;
  try {
    return Object.keys(localStorage).some((key) =>
      /^sb-.+-auth-token$/.test(key),
    );
  } catch {
    return false;
  }
}

// Confirms the stored session, refreshing an expired access token if needed.
export async function hasSession() {
  if (!mayHaveSession()) return false;
  try {
    const { data } = await (await connect()).auth.getSession();
    return !!data.session;
  } catch {
    return false;
  }
}

type State = {
  mode: LocalMode | "account";
  data: Data;
  email: string;
  scope: string;
  status: string;
  ready: boolean;
  hasGuest: boolean;
  fresh: boolean;
  sync?: SyncState;
  unsaved: boolean;
  userId?: string;
};

const initial: State = {
  data: emptyData,
  mode: "guest",
  scope: "",
  email: "",
  status: "불러오는 중",
  ready: false,
  hasGuest: false,
  fresh: false,
  unsaved: false,
};

function guestExists() {
  try {
    return !!readLocal(localStorage, "guest");
  } catch {
    return false;
  }
}

export function useWorkspace() {
  const [state, set] = useState<State>(initial);
  const [db, setDb] = useState<SupabaseClient>();
  const session = useRef<Sync | null>(null);
  const scope = useRef("");
  const [configError, setConfigError] = useState(false);

  const openLocal = useCallback((fresh?: Data) => {
    session.current?.close();
    session.current = null;
    const newScope = (scope.current = crypto.randomUUID());
    const mode = "guest";
    let data = fresh ?? emptyData;
    let status = "이 기기에 저장";
    let unsaved = false;
    try {
      data = fresh ?? readLocal(localStorage, "guest") ?? emptyData;
      if (fresh) writeLocal(localStorage, mode, data);
    } catch {
      data = fresh ?? emptyData;
      status = "기기 저장소 확인 필요";
      unsaved = !!fresh;
    }
    set({
      ...initial,
      ready: true,
      data,
      mode,
      scope: newScope,
      status,
      hasGuest: guestExists(),
      unsaved,
    });
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let user: string | null | undefined;
    const refresh = () => {
      void session.current?.refresh();
    };
    const retry = () => {
      void session.current?.flush();
      refresh();
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", retry);

    if (!url || !publicKey) openLocal();
    else
      connect()
        .then((supabase) => {
          if (!active) return;
          setDb(supabase);
          const listener = supabase.auth.onAuthStateChange((_event, auth) => {
            if (!active) return;
            const id = auth?.user.id ?? null;
            if (user === id) return;
            user = id;
            if (!id) {
              openLocal();
              return;
            }
            session.current?.close();
            const newScope = (scope.current = crypto.randomUUID());
            set({
              ...initial,
              scope: newScope,
              mode: "account",
              data: emptyData,
              userId: id,
              email: (auth?.user.email ?? "").replace(idDomain, ""),
              hasGuest: guestExists(),
            });
            const sync = new Sync(
              accountRemote(supabase, id),
              (stage, incoming) => {
                if (!active || session.current !== sync) return;
                const unsaved = ["pending", "failed", "conflict"].includes(
                  stage,
                );
                const reset = incoming !== undefined;
                if (reset) scope.current = crypto.randomUUID();
                const key = scope.current;
                set((old) => ({
                  ...old,
                  data: reset ? (incoming ?? emptyData) : old.data,
                  fresh: reset ? incoming === null : old.fresh,
                  ready: stage !== "loading",
                  scope: key,
                  sync: stage,
                  status: syncLabel[stage],
                  unsaved,
                }));
              },
            );
            session.current = sync;
            // Run database requests outside the Supabase auth callback.
            setTimeout(() => void sync.refresh(), 0);
          });
          unsubscribe = () => listener.data.subscription.unsubscribe();
        })
        .catch(() => {
          if (!active) return;
          setConfigError(true);
          openLocal();
        });
    return () => {
      active = false;
      unsubscribe?.();
      session.current?.close();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", retry);
    };
  }, [openLocal]);

  useEffect(() => {
    if (!state.unsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state.unsaved]);

  const current = () => state.ready && state.scope === scope.current;
  const save = (value: Data, reset = false) => {
    if (!current()) return false;
    let data: Data;
    try {
      data = normalize(value);
    } catch {
      set((old) => ({ ...old, status: "저장 형식 또는 용량 확인 필요" }));
      return false;
    }
    if (state.mode === "account") {
      if (!session.current?.save(data)) return false;
      const key = reset ? (scope.current = crypto.randomUUID()) : scope.current;
      set((old) => ({ ...old, data, scope: key, fresh: false }));
      return true;
    }
    if (reset) {
      openLocal(data);
      return true;
    }
    try {
      writeLocal(localStorage, state.mode, data);
      set((old) => ({
        ...old,
        data,
        status: "이 기기에 저장",
        unsaved: false,
        hasGuest: state.mode === "guest" || old.hasGuest,
      }));
    } catch {
      set((old) => ({
        ...old,
        data,
        status: "저장 실패 · 백업 필요",
        unsaved: true,
      }));
      return false;
    }
    return true;
  };
  function clear() {
    if (!current()) return;
    if (state.mode === "account") {
      save(emptyData, true);
      return;
    }
    localStorage.removeItem(localKey(state.mode));
    localStorage.removeItem(legacyKey(state.mode));
    openLocal();
  }
  async function logout(remove = false, password = "") {
    if (!db || !current() || !state.userId)
      throw new Error("계정을 다시 확인해 주세요.");
    if (remove) {
      const auth = await db.auth.getSession();
      const user = auth.data.session;
      if (!user || user.user.id !== state.userId)
        throw new Error("다시 로그인해 주세요.");
      if (idAccounts)
        await accountAction(
          "delete",
          state.userId,
          password,
          user.access_token,
        );
      else {
        const result = await fetch("/api/account", {
          method: "DELETE",
          headers: {
            Authorization: "Bearer " + user.access_token,
            "X-Confirm-Account": state.userId,
          },
        });
        if (!result.ok)
          throw new Error(
            result.status === 503
              ? "탈퇴용 서버 키가 설정되지 않았습니다."
              : "계정을 삭제하지 못했습니다. 다시 로그인해 주세요.",
          );
      }
    }
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error)
      throw new Error("로그아웃하지 못했습니다. 연결을 확인해 주세요.");
  }

  return {
    ...state,
    save,
    clear,
    logout,
    cloud: !!db,
    client: db,
    idAccounts,
    async signIn(id: string, password: string, create: boolean) {
      if (
        !db ||
        !idAccounts ||
        !current() ||
        state.mode !== "guest" ||
        state.unsaved
      )
        throw new Error("저장 상태와 서버 연결을 확인해 주세요.");
      const email = loginAddress(id);
      if (create) {
        checkPassword(password);
        await accountAction("register", email.split("@")[0], password);
      }
      if (!current()) return;
      const result = await db.auth.signInWithPassword({ email, password });
      if (result.error)
        throw new Error(
          create
            ? "가입했습니다. 로그인 화면에서 다시 시도해 주세요."
            : result.error.status === 429
              ? "잠시 후 다시 시도해 주세요."
              : "아이디 또는 비밀번호가 맞지 않습니다.",
        );
    },
    async changePassword(password: string, next: string) {
      checkPassword(next);
      if (!db || !idAccounts || !current() || !state.userId || state.unsaved)
        throw new Error("계정과 저장 상태를 확인해 주세요.");
      if (password === next)
        throw new Error("기존과 다른 비밀번호를 입력하세요.");
      const { createClient } = await import("@supabase/supabase-js");
      const check = createClient(url!, publicKey!, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
          storageKey: "gp.reauth." + crypto.randomUUID(),
        },
      });
      const verified = await check.auth.signInWithPassword({
        email: loginAddress(state.email),
        password,
      });
      if (verified.data.user?.id !== state.userId)
        throw new Error("현재 비밀번호가 맞지 않습니다.");
      await check.auth.signOut({ scope: "local" });
      if (!current()) throw new Error("다시 로그인해 주세요.");
      const { data, error } = await db.auth.updateUser({
        password: next,
        current_password: password,
      });
      if (error || data.user?.id !== state.userId)
        throw new Error("현재 비밀번호를 확인하고 다시 시도하세요.");
    },
    configError,
    reload: () => session.current?.refresh(true),
    retry: () => session.current?.flush(),
    async login(email?: string) {
      if (!db) throw new Error("로그인 설정을 확인해 주세요.");
      const redirectTo = location.origin + "/";
      const result = email
        ? await db.auth.signInWithOtp({
            email,
            options: { emailRedirectTo: redirectTo },
          })
        : await db.auth.signInWithOAuth({
            provider: "google",
            options: { redirectTo },
          });
      if (result.error)
        throw new Error(
          "로그인 요청이 실패했습니다. 잠시 후 다시 시도해 주세요.",
        );
    },
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
