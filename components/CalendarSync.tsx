"use client";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CalendarPlus, Copy } from "lucide-react";
import { Button } from "@/components/ui";
import { isIOS } from "@/lib/push";

async function feedUrl(db: SupabaseClient) {
  const token = (await db.auth.getSession()).data.session?.access_token;
  const response = await fetch("/api/calendar", {
    method: "POST",
    cache: "no-store",
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.url)
    throw Error(json.error || "캘린더 주소를 만들지 못했어요.");
  return json.url as string;
}

const webcal = (url: string) => url.replace(/^https?:/, "webcal:");
export const googleAddUrl = (url: string) =>
  "https://calendar.google.com/calendar/r?cid=" + encodeURIComponent(webcal(url));

/**
 * Subscribes Google Calendar (or the iPhone Calendar app) to a private feed
 * of this semester's classes and notice deadlines, kept up to date by the
 * calendar app itself.
 */
export default function CalendarSync({ db }: { db?: SupabaseClient | null }) {
  const [url, setUrl] = useState(""),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const get = async () => {
    if (url) return url;
    if (!db) throw Error("로그인하면 캘린더에 연결할 수 있어요.");
    const made = await feedUrl(db);
    setUrl(made);
    return made;
  };
  const run = async (task: (url: string) => Promise<void> | void) => {
    setBusy(true);
    setMessage("");
    try {
      await task(await get());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "실패했어요.");
    } finally {
      setBusy(false);
    }
  };
  // The tab opens on the tap itself so the browser does not block it.
  const openGoogle = async () => {
    const tab = window.open("", "_blank");
    setBusy(true);
    setMessage("");
    try {
      const u = googleAddUrl(await get());
      if (tab) tab.location.href = u;
      else window.location.href = u;
      setMessage("구글 캘린더에서 '추가'를 누르면 연결돼요.");
    } catch (error) {
      tab?.close();
      setMessage(error instanceof Error ? error.message : "실패했어요.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack calendar-sync">
      <div className="row phone-app-head">
        <CalendarPlus size={18} aria-hidden />
        <b>구글 캘린더에 시간표·마감 넣기</b>
      </div>
      <p className="muted">
        이번 학기 수업은 매주 반복 일정으로, 공지 마감은 종일 일정으로 들어가요.
        시간표를 바꾸면 구글 캘린더도 반나절~하루 안에 따라 바뀌어요.
      </p>
      {!db ? (
        <p className="muted">로그인하면 캘린더에 연결할 수 있어요.</p>
      ) : (
        <div className="row wrap">
          <Button disabled={busy} onClick={openGoogle}>
            구글 캘린더에 추가
          </Button>
          {isIOS() && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => run((u) => void (window.location.href = webcal(u)))}
            >
              아이폰 캘린더에 추가
            </Button>
          )}
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async (u) => {
                await navigator.clipboard.writeText(u);
                setMessage("주소를 복사했어요. 남에게 알려 주지 마세요.");
              })
            }
          >
            <Copy size={14} aria-hidden /> 주소 복사
          </Button>
        </div>
      )}
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
