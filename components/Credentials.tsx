"use client";
import { useState } from "react";
import { Cloud, LockKeyhole, UserRoundPlus } from "lucide-react";
import type { Workspace } from "@/lib/storage";

export function Credentials({ w, close }: { w: Workspace; close: () => void }) {
  const account = w.mode === "account";
  const [step, setStep] = useState<
    "login" | "register" | "change" | "delete" | "idle"
  >(account ? "idle" : "login");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const creating = step === "register",
    changing = step === "change",
    deleting = step === "delete";
  const move = (s: typeof step) => {
    setError("");
    setNotice("");
    setStep(s);
  };
  return (
    <div className="gp-credentials stack">
      {account ? (
        step === "idle" && (
          <div className="row wrap">
            <button
              className="btn"
              disabled={w.unsaved}
              onClick={() => move("change")}
            >
              <LockKeyhole size={15} />
              비밀번호 변경
            </button>
            <button
              className="btn danger"
              disabled={w.unsaved}
              onClick={() => move("delete")}
            >
              회원 탈퇴
            </button>
          </div>
        )
      ) : (
        <>
          <div className="tabs">
            <button
              aria-pressed={!creating}
              disabled={busy}
              onClick={() => move("login")}
            >
              로그인
            </button>
            <button
              aria-pressed={creating}
              disabled={busy}
              onClick={() => move("register")}
            >
              회원가입
            </button>
          </div>
          <p className="muted">
            개인 계정으로 로그인하면 다른 기기에서도 내 성적과 수강 계획을
            이어서 볼 수 있습니다.
          </p>
        </>
      )}
      {step !== "idle" && (
        <form
          key={step}
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const form = new FormData(e.currentTarget);
            const get = (name: string) => String(form.get(name) ?? "");
            setError("");
            setBusy(true);
            try {
              if ((creating || changing) && get("new") !== get("confirm"))
                throw new Error("비밀번호 확인이 일치하지 않습니다.");
              if (changing) {
                await w.changePassword(get("password"), get("new"));
                move("idle");
                setNotice("비밀번호를 변경했습니다.");
              } else if (deleting) {
                await w.logout(true, get("password"));
                close();
              } else {
                await w.signIn(
                  get("id"),
                  get(creating ? "new" : "password"),
                  creating,
                );
              }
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
          }}
        >
          {account ? (
            <>
              <h3>{changing ? "비밀번호 변경" : "회원 탈퇴"}</h3>
              <input
                name="id"
                type="hidden"
                value={w.email}
                autoComplete="username"
              />
              {deleting && (
                <p className="warning">
                  계정과 서버의 모든 학업 기록이 영구 삭제됩니다. 이 기기의
                  게스트 기록은 유지됩니다.
                </p>
              )}
            </>
          ) : (
            <label>
              아이디
              <input
                autoComplete="username"
                name="id"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={24}
                required
                placeholder="영문으로 시작하는 영문·숫자·밑줄 4~24자"
              />
            </label>
          )}
          {!creating && (
            <label>
              {account ? "현재 비밀번호" : "비밀번호"}
              <input
                type="password"
                name="password"
                autoComplete="current-password"
                required
                maxLength={72}
              />
            </label>
          )}
          {(creating || changing) && (
            <>
              <label>
                {changing ? "새 비밀번호" : "비밀번호"}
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
            </>
          )}
          {creating && (
            <>
              <p className="muted">
                학번이나 실명 대신 별도의 아이디를 사용하세요. 이메일을 수집하지
                않아 비밀번호 분실 시 복구가 어렵습니다.
              </p>
              <label className="gp-consent">
                <input type="checkbox" required />{" "}
                <span>
                  계정 생성과 동기화를 위해 아이디, 학적, 성적, 계획 및 설정을
                  탈퇴 시까지 Supabase 서울 리전에 저장하는 데 동의합니다.
                  성적표 원본은 전송하지 않습니다. 동의하지 않아도 게스트로
                  사용할 수 있습니다.
                </span>
              </label>
              <p className="gp-policy">
                <a href="/terms" target="_blank">
                  이용약관
                </a>{" "}
                ·{" "}
                <a href="/privacy" target="_blank">
                  개인정보처리방침
                </a>
              </p>
            </>
          )}
          {deleting && (
            <label className="gp-consent">
              <input type="checkbox" required /> 계정과 서버 기록을 영구
              삭제하는 데 동의합니다.
            </label>
          )}
          {error && (
            <p className="warning" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className={deleting ? "btn danger" : "btn primary"}
            disabled={busy || w.unsaved}
          >
            {!account &&
              (creating ? <UserRoundPlus size={17} /> : <Cloud size={17} />)}
            {busy
              ? "처리 중…"
              : creating
                ? "계정 만들기"
                : deleting
                  ? "계정 영구 삭제"
                  : changing
                    ? "비밀번호 저장"
                    : "내 계정으로 로그인"}
          </button>
          {account && (
            <button
              type="button"
              disabled={busy}
              className="btn"
              onClick={() => move("idle")}
            >
              취소
            </button>
          )}
        </form>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
