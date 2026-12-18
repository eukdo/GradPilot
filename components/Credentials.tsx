"use client";
import { useState, type FormEvent } from "react";
import { Cloud, LockKeyhole } from "lucide-react";
import type { Workspace } from "@/lib/storage";

function useForm(task: (get: (name: string) => string) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setError("");
    setBusy(true);
    try {
      await task((name) => String(form.get(name) ?? ""));
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "연결을 확인하고 다시 시도하세요."
          : err instanceof Error
            ? err.message
            : "요청을 완료하지 못했습니다.",
      );
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, submit };
}

/** The one sign-in form: this site has a single owner account. */
export function SignIn({ w }: { w: Workspace }) {
  const { busy, error, submit } = useForm((get) =>
    w.signIn(get("id"), get("password")),
  );
  return (
    <form className="gp-credentials stack" onSubmit={submit}>
      <label>
        아이디
        <input
          autoComplete="username"
          name="id"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={24}
          required
        />
      </label>
      <label>
        비밀번호
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={72}
        />
      </label>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn primary" disabled={busy}>
        <Cloud size={17} />
        {busy ? "확인 중…" : "로그인"}
      </button>
    </form>
  );
}

export function ChangePassword({ w }: { w: Workspace }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const { busy, error, submit } = useForm(async (get) => {
    if (get("new") !== get("confirm"))
      throw new Error("비밀번호 확인이 일치하지 않습니다.");
    await w.changePassword(get("password"), get("new"));
    setOpen(false);
    setNotice("비밀번호를 변경했습니다.");
  });
  if (!open)
    return (
      <div className="gp-credentials stack">
        <div className="row wrap">
          <button
            className="btn"
            disabled={w.unsaved}
            onClick={() => {
              setNotice("");
              setOpen(true);
            }}
          >
            <LockKeyhole size={15} />
            비밀번호 변경
          </button>
        </div>
        {notice && <p role="status">{notice}</p>}
      </div>
    );
  return (
    <form className="gp-credentials stack" onSubmit={submit}>
      <h3>비밀번호 변경</h3>
      <input name="id" type="hidden" value={w.email} autoComplete="username" />
      <label>
        현재 비밀번호
        <input
          type="password"
          name="password"
          autoComplete="current-password"
          required
          maxLength={72}
        />
      </label>
      <label>
        새 비밀번호
        <input
          type="password"
          name="new"
          required
          minLength={12}
          maxLength={72}
          autoComplete="new-password"
          placeholder="12자 이상 · 최대 72바이트"
        />
      </label>
      <label>
        비밀번호 확인
        <input
          type="password"
          name="confirm"
          required
          autoComplete="new-password"
          maxLength={72}
        />
      </label>
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        className="btn primary"
        disabled={busy || w.unsaved}
      >
        {busy ? "처리 중…" : "비밀번호 저장"}
      </button>
      <button
        type="button"
        disabled={busy}
        className="btn"
        onClick={() => setOpen(false)}
      >
        취소
      </button>
    </form>
  );
}
