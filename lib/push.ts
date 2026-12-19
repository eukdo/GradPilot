"use client";
import type { SupabaseClient } from "@supabase/supabase-js";

// Home-screen app (PWA) and Web Push on the browser side. iPhone allows push
// only for a site added to the home screen and opened from there (iOS 16.4+).

export type PushState =
  | "unsupported" // no service worker / push in this browser
  | "install" // iPhone Safari tab: add to home screen first
  | "denied" // notifications blocked in settings
  | "off"
  | "on";

export function isIOS() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/** Opened from the home-screen icon rather than a browser tab. */
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Registers /sw.js once. Production only, so dev builds never get cached. */
export function registerServiceWorker() {
  if (
    process.env.NODE_ENV !== "production" ||
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator) ||
    window.yonseiDesktop
  )
    return;
  navigator.serviceWorker
    .register("/sw.js", { scope: "/", updateViaCache: "none" })
    .catch(() => {});
}

export async function pushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  const pushable =
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;
  if (!pushable) return isIOS() && !isStandalone() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  return subscription ? "on" : "off";
}

function keyBytes(base64: string) {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const deviceName = () =>
  isIOS() ? "iPhone" : /Android/.test(navigator.userAgent) ? "Android" : "브라우저";

/** Asks permission (must run from a tap), subscribes and saves this device. */
export async function enablePush(db: SupabaseClient) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw Error("알림이 허용되지 않았어요. 설정 앱에서 막학기 알림을 켜 주세요.");
  const response = await fetch("/api/push", { cache: "no-store" });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.publicKey)
    throw Error(json.error || "서버에 알림 키가 아직 설정되지 않았어요.");
  const registration =
    (await navigator.serviceWorker.getRegistration("/")) ??
    (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(json.publicKey),
    }));
  const raw = subscription.toJSON();
  const { error } = await db.from("push_subscriptions").upsert(
    {
      endpoint: raw.endpoint,
      p256dh: raw.keys?.p256dh,
      auth: raw.keys?.auth,
      device: deviceName(),
    },
    { onConflict: "endpoint" },
  );
  if (error) throw Error("이 기기를 알림 대상에 저장하지 못했어요.");
}

export async function disablePush(db: SupabaseClient) {
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await db.from("push_subscriptions").delete().eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe();
}

/** A test push; `weekly` sends this week's 주간 브리핑 now. */
export async function testPush(db: SupabaseClient, kind?: "weekly") {
  const token = (await db.auth.getSession()).data.session?.access_token;
  const response = await fetch("/api/push", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify({ kind: kind ?? "test" }),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(json.error || "알림을 보내지 못했어요.");
}
