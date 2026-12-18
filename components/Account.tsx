"use client";

import { useRef, useState } from "react";
import {
  Download,
  Upload,
  LogOut,
  Mail,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { backup, maxBytes, readLocal, restore } from "@/lib/cloudData";
import { guestTransfer } from "@/lib/guestTransfer";
import type { Workspace } from "@/lib/storage";
import { Credentials } from "./Credentials";
import { PlanPanel } from "./Pro";

function download(w: Workspace) {
  const file = new Blob([backup(w.data, false)], { type: "application/json" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download =
    "gradpilot-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export default function Account({
  workspace: w,
  close,
}: {
  workspace: Workspace;
  close: () => void;
}) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<ReturnType<typeof guestTransfer>>();
  const file = useRef<HTMLInputElement>(null);
  const account = w.mode === "account";

  const blocked = w.sync === "unavailable";
  const cannotSave = blocked || w.sync === "conflict";
  const caption = account ? "계정" : "게스트";

  async function run(task: () => unknown) {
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
  }
  async function read(file: File) {
    let value;
    try {
      if (file.size > maxBytes + 1024) throw new Error();
      value = restore(await file.text(), false);
    } catch {
      throw new Error("올바른 " + "개인" + " 백업 파일인지 확인해 주세요.");
    }
    if (
      !confirm(
        "현재 " +
          caption +
          " 데이터를 백업의 과목 " +
          value.courses.length +
          "개와 계획 " +
          value.plans.length +
          "개로 교체할까요?",
      )
    )
      return;
    if (!w.save(value, true))
      throw new Error("복원할 수 없습니다. 저장 상태를 확인해 주세요.");
    close();
  }

  return (
    <div className="stack" style={{ fontSize: 14, overflowWrap: "anywhere" }}>
      <div className="gp-identity">
        <h3>{account ? w.email : caption + " 모드"}</h3>
        <p className="muted" role="status">
          {w.status} · 이수 내역 {w.data.courses.length}개 · 계획{" "}
          {w.data.plans.length}개
        </p>
      </div>

      {account ? (
        <div className="stack">
          {w.sync === "synced" && (
            <p className="muted">
              수정하면 자동 저장됩니다. 다른 기기에서 변경했다면 이 창으로
              돌아오거나 새로고침하세요. 공용 기기에서는 사용 후 로그아웃하세요.
            </p>
          )}
          {w.sync === "failed" && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => run(w.retry)}
            >
              <RefreshCw size={16} />
              동기화 재시도
            </button>
          )}
          {cannotSave && (
            <>
              <p style={{ color: "var(--danger)" }}>
                {blocked
                  ? "계정 데이터를 불러오기 전에는 변경 내용을 저장할 수 없습니다."
                  : "다른 기기에서 수정했습니다. 현재 변경을 백업한 후 서버 데이터를 다시 불러오세요."}
              </p>
              <button
                className="btn"
                disabled={busy}
                onClick={() => {
                  if (
                    blocked ||
                    confirm("저장되지 않은 변경을 버리고 다시 불러올까요?")
                  )
                    void run(w.reload);
                }}
              >
                서버에서 다시 불러오기
              </button>
            </>
          )}
          {w.hasGuest && !cannotSave && !preview && (
            <button
              className="btn"
              disabled={busy || w.unsaved}
              onClick={() =>
                run(() => {
                  const guest = readLocal(localStorage, "guest");
                  if (!guest)
                    throw new Error("이 기기의 게스트 데이터가 없습니다.");
                  try {
                    setPreview(guestTransfer(w.data, guest, w.fresh));
                  } catch {
                    throw new Error(
                      "데이터 용량이나 형식을 확인해 주세요. 게스트 원본은 그대로 유지됩니다.",
                    );
                  }
                })
              }
            >
              이 기기의 게스트 데이터 가져오기
            </button>
          )}
          {preview && !cannotSave && (
            <section className="gp-transfer-preview stack">
              <h3>가져올 기록 확인</h3>
              <p>
                과목 {preview.added}개와 계획 {preview.plans}개를 추가합니다.
              </p>
              <p>
                {preview.fresh
                  ? "새 계정에 게스트 학적과 목표 평점도 복사합니다."
                  : "계정의 학적과 목표 평점을 유지합니다. 중복 " +
                    preview.skipped +
                    "개 중 내용이 다른 " +
                    preview.conflicts +
                    "개는 기존 계정 기록을 유지합니다."}
              </p>
              <p>
                이 기기에 게스트 원본이 남습니다. 본인 기록인지 확인한 뒤
                진행하세요.
              </p>
              <div className="row wrap">
                <button className="btn" onClick={() => setPreview(undefined)}>
                  돌아가기
                </button>
                <button
                  className="btn primary"
                  disabled={
                    busy ||
                    w.unsaved ||
                    (!preview.added && !preview.plans && !preview.fresh)
                  }
                  onClick={() => {
                    if (w.save(preview.data, true)) close();
                    else setMessage("저장 상태를 확인해 주세요.");
                  }}
                >
                  계정에 가져오기
                </button>
              </div>
            </section>
          )}
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              run(async () => {
                if (
                  w.unsaved &&
                  !confirm(
                    "동기화되지 않은 변경 사항이 사라질 수 있습니다. 로그아웃할까요?",
                  )
                )
                  return;
                await w.logout();
                close();
              })
            }
          >
            <LogOut size={16} />
            로그아웃
          </button>
        </div>
      ) : (
        <>
          {w.cloud && w.idAccounts ? (
            <Credentials w={w} close={close} />
          ) : w.cloud ? (
            <div className="stack">
              <button
                className="btn"
                disabled={busy || w.unsaved}
                onClick={() => run(() => w.login())}
              >
                Google로 계속하기
              </button>
              <form
                className="row"
                style={{ flexWrap: "wrap" }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    await w.login(email);
                    setMessage(
                      "이메일로 받은 로그인 링크를 이 브라우저에서 열어 주세요.",
                    );
                  });
                }}
              >
                <input
                  style={{ minWidth: 0, flex: "1 1 160px" }}
                  autoComplete="email"
                  aria-label="이메일 주소"
                  placeholder="이메일 주소"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button className="btn primary" disabled={busy || w.unsaved}>
                  <Mail size={16} />
                  로그인 링크 받기
                </button>
              </form>
              <p className="muted">
                처음 로그인하면 계정이 생성됩니다. 로그인 후 계정에서 게스트
                기록을 가져올 수 있습니다.
              </p>
            </div>
          ) : (
            <p className="muted">
              {w.configError
                ? "로그인 서버 설정을 확인해 주세요."
                : "이 브라우저에만 저장됩니다. 기기나 주소를 바꾸기 전에 백업을 다운로드하세요."}
            </p>
          )}
        </>
      )}

      <PlanPanel />

      {!blocked && (
        <div
          className="stack"
          style={{ borderTop: "1px solid var(--line)", paddingTop: 18 }}
        >
          <h3>데이터 관리</h3>
          <p className="muted">
            백업 파일에는 성적과 학업 계획이 포함됩니다. 안전한 곳에 보관하세요.
          </p>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button
              className="btn"
              disabled={busy}
              onClick={() => run(() => download(w))}
            >
              <Download size={16} />
              백업 다운로드
            </button>
            <button
              className="btn"
              disabled={busy || cannotSave}
              onClick={() => file.current?.click()}
            >
              <Upload size={16} />
              백업 복원
            </button>
            <input
              hidden
              ref={file}
              type="file"
              accept=".json"
              aria-label="백업 JSON"
              onChange={(e) => {
                const selected = e.target.files?.[0];
                e.target.value = "";
                if (selected) void run(() => read(selected));
              }}
            />
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <button
              className="btn danger"
              disabled={busy || cannotSave}
              onClick={() =>
                run(() => {
                  if (
                    confirm(
                      "현재 " +
                        caption +
                        "의 모든 과목과 계획, 설정을 초기화할까요? 되돌릴 수 없습니다.",
                    )
                  ) {
                    w.clear();
                    close();
                  }
                })
              }
            >
              <Trash2 size={16} />
              데이터 삭제
            </button>
          </div>
        </div>
      )}
      {account && w.idAccounts && <Credentials w={w} close={close} />}
      {account && !w.idAccounts && (
        <button
          className="btn danger"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (
                prompt(
                  "계정과 서버의 학업 기록이 영구 삭제됩니다. 이 기기의 게스트 기록은 유지됩니다. 진행하려면 ‘탈퇴’를 입력하세요.",
                ) !== "탈퇴"
              )
                return;
              await w.logout(true);
              close();
            })
          }
        >
          회원 탈퇴
        </button>
      )}
      {message && <p role="status">{message}</p>}
      <p className="gp-policy">
        <a href="/terms" target="_blank">
          이용약관
        </a>{" "}
        ·{" "}
        <a href="/privacy" target="_blank">
          개인정보처리방침
        </a>
      </p>
    </div>
  );
}
