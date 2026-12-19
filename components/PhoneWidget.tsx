"use client";
import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Copy, Download, LayoutGrid, Lock, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui";
import { widgetScript } from "@/lib/widget-script";

async function widgetUrl(db: SupabaseClient) {
  const token = (await db.auth.getSession()).data.session?.access_token;
  if (!token) throw Error("로그인한 뒤 시도해 주세요.");
  const r = await fetch("/api/widget", {
    method: "POST",
    headers: { Authorization: "Bearer " + token },
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || !body.token) throw Error(body.error || "위젯 주소를 만들지 못했어요.");
  return location.origin + "/api/widget?t=" + encodeURIComponent(body.token);
}

/**
 * iPhone Home and Lock Screen widget through Scriptable (free): copies a
 * script with this account's data link filled in.
 */
export default function PhoneWidget({ db }: { db?: SupabaseClient | null }) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const copy = async () => {
    if (!db) return;
    setBusy(true);
    setMessage("");
    try {
      // Safari keeps the clipboard write tied to the tap only if the text
      // is a promise handed over right away.
      const text = widgetUrl(db).then(widgetScript);
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write)
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/plain": text.then((t) => new Blob([t], { type: "text/plain" })),
          }),
        ]);
      else await navigator.clipboard.writeText(await text);
      setMessage("스크립트를 복사했어요. Scriptable에 붙여 넣어 주세요.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "복사하지 못했어요.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack phone-app">
      <div className="row phone-app-head">
        <LayoutGrid size={18} aria-hidden />
        <b>아이폰 위젯</b>
      </div>
      <p className="muted">
        홈 화면과 잠금 화면에 다음 수업과 가까운 마감을 띄워요. 무료 앱
        Scriptable을 써요.
      </p>
      <ol className="install-steps">
        <li>
          <Download size={16} aria-hidden />
          <span>
            App Store에서 <b>Scriptable</b>을 설치해요
          </span>
        </li>
        <li>
          <Copy size={16} aria-hidden />
          <span>
            아래 버튼으로 복사한 뒤 Scriptable에서 <b>+</b>를 눌러 붙여 넣어요
          </span>
        </li>
        <li>
          <SquarePlus size={16} aria-hidden />
          <span>
            홈 화면을 길게 눌러 <b>Scriptable</b> 위젯을 추가하고, 위젯을 눌러
            방금 만든 스크립트를 골라요
          </span>
        </li>
        <li>
          <Lock size={16} aria-hidden />
          <span>
            잠금 화면도 길게 눌러 <b>사용자화</b> → 위젯에서 같은 방법으로 넣어요
          </span>
        </li>
      </ol>
      {db ? (
        <Button variant="outline" disabled={busy} onClick={copy}>
          {busy ? "만드는 중…" : "위젯 스크립트 복사"}
        </Button>
      ) : (
        <p className="muted">로그인하면 내 시간표로 위젯을 만들 수 있어요.</p>
      )}
      <p className="hint">
        스크립트에는 내 위젯 전용 주소가 들어 있어요. 다른 사람에게 보내지
        마세요.
      </p>
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
