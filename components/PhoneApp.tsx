"use client";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BellRing, Share, SquarePlus, Smartphone } from "lucide-react";
import { Button } from "@/components/ui";
import {
  disablePush,
  enablePush,
  isIOS,
  pushState,
  testPush,
  type PushState,
} from "@/lib/push";

const phone = () =>
  typeof navigator !== "undefined" &&
  /iPhone|iPod|Android/.test(navigator.userAgent);

function InstallSteps() {
  return (
    <ol className="install-steps">
      <li>
        <Share size={16} aria-hidden />
        <span>
          사파리 아래쪽 <b>공유</b> 버튼을 눌러요
        </span>
      </li>
      <li>
        <SquarePlus size={16} aria-hidden />
        <span>
          <b>홈 화면에 추가</b>를 골라요
        </span>
      </li>
      <li>
        <Smartphone size={16} aria-hidden />
        <span>
          홈 화면의 <b>막학기</b> 아이콘으로 열면 알림을 켤 수 있어요
        </span>
      </li>
    </ol>
  );
}

/**
 * Home-screen app and deadline push for this device. `compact` is the card
 * on 공지·마감, shown only on a phone that has not finished the setup.
 */
export default function PhoneApp({
  db,
  compact = false,
}: {
  db?: SupabaseClient | null;
  compact?: boolean;
}) {
  const [state, setState] = useState<PushState | null>(null),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    pushState().then(setState, () => setState("unsupported"));
  }, []);
  if (!state) return null;
  if (compact && (!phone() || state === "on" || state === "unsupported"))
    return null;
  const run = async (task: () => Promise<void>, done: string) => {
    setBusy(true);
    setMessage("");
    try {
      await task();
      setMessage(done);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "실패했어요.");
    } finally {
      setBusy(false);
      setState(await pushState().catch(() => "unsupported" as const));
    }
  };
  const ios = isIOS();
  return (
    <div className={compact ? "panel phone-app" : "stack phone-app"}>
      <div className="row phone-app-head">
        <BellRing size={18} aria-hidden />
        <b>폰으로 마감 알림 받기</b>
      </div>
      {state === "install" ? (
        <>
          <p className="muted">
            아이폰은 홈 화면에 추가한 막학기에서만 알림을 받을 수 있어요.
          </p>
          <InstallSteps />
        </>
      ) : state === "unsupported" ? (
        <p className="muted">
          이 브라우저는 알림을 지원하지 않아요.
          {ios && " iOS 16.4 이상에서 홈 화면에 추가한 뒤 열어 주세요."}
        </p>
      ) : state === "denied" ? (
        <p className="muted">
          알림이 꺼져 있어요. 설정 앱 → 알림 → 막학기에서 허용해 주세요.
        </p>
      ) : !db ? (
        <p className="muted">로그인하면 이 기기로 알림을 보낼 수 있어요.</p>
      ) : state === "off" ? (
        <>
          <p className="muted">
            공지 마감이 7일·3일·1일 남았을 때와 당일 아침 9시쯤 알려 드려요.
            월요일 아침 8시에는 이번 주 수업·마감·새 공지를 모은 주간 브리핑도
            보내요.
          </p>
          <Button
            disabled={busy}
            onClick={() =>
              run(
                async () => {
                  await enablePush(db);
                  await testPush(db).catch(() => {});
                },
                "알림을 켰어요. 확인 알림을 보냈어요.",
              )
            }
          >
            {busy ? "켜는 중…" : "이 기기에서 알림 켜기"}
          </Button>
        </>
      ) : (
        <>
          <p className="muted">
            이 기기로 마감 알림을 받고 있어요. 매일 아침 9시쯤 확인하고,
            월요일 아침 8시에는 주간 브리핑을 보내요.
          </p>
          <div className="row wrap">
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => run(() => testPush(db), "확인 알림을 보냈어요.")}
            >
              확인 알림 보내기
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(() => testPush(db, "weekly"), "이번 주 브리핑을 보냈어요.")
              }
            >
              주간 브리핑 지금 받기
            </Button>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => run(() => disablePush(db), "알림을 껐어요.")}
            >
              알림 끄기
            </Button>
          </div>
        </>
      )}
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
