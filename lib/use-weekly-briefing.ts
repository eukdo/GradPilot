"use client";
// Desktop app only: the first time the app is open on or after Monday 08:00
// (Korea) each week, raise one system notification with the 주간 브리핑.
// Phones get the same message by Web Push (/api/push/weekly).
import { useEffect, useRef } from "react";
import { desktop } from "./desktop";
import { briefing, briefingMessage } from "./briefing";
import { seoulNow } from "./today";
import type { Data } from "./types";

const KEY = "makhakgi.briefing.sent";
const EVERY = 30 * 60000;

/** True once the week's briefing is due and not sent yet. */
export function briefingDue(week: string, sent: string | null, now = new Date()) {
  if (sent === week) return false;
  const { weekday, hour } = seoulNow(now);
  return weekday > 0 || hour >= 8;
}

export function useWeeklyBriefing(data: Data) {
  const latest = useRef(data);
  latest.current = data;
  useEffect(() => {
    const d = desktop();
    if (!d?.notify) return;
    let stop = false;
    const check = async () => {
      try {
        const r = await fetch("/api/notices");
        const body = await r.json().catch(() => ({}));
        if (stop) return;
        const b = briefing(
          latest.current,
          Array.isArray(body.notices) ? body.notices : [],
        );
        if (!briefingDue(b.week, localStorage.getItem(KEY))) return;
        const m = briefingMessage(b);
        d.notify!(m.title, m.body);
        localStorage.setItem(KEY, b.week);
      } catch {}
    };
    check();
    const id = setInterval(check, EVERY);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);
}
