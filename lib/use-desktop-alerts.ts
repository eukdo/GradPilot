"use client";
// Desktop app only: while it runs in the tray, check school notices every
// 30 minutes and raise a system notification for new 장학·수강·졸업·학적
// notices, remind of approaching deadlines (LearnUs 과제·퀴즈, 수강신청,
// 등록금, 장학, 졸업 and the student's own) at the D-days they picked, and a
// few hours before a LearnUs deadline, and warn of library
// books due tomorrow (from the last 도서관 대출현황 read). The tray menu
// lists the nearest deadlines.
import { useEffect } from "react";
import { desktop } from "./desktop";
import { seoulToday, type Notice } from "./notices";
import { worthAlert } from "./notice-watch";
import {
  collectDeadlines,
  dueReminders,
  learnusDeadlines,
  onDeadlineSettings,
  readMine,
  readSent,
  readSettings,
  trayItems,
  writeSent,
} from "./deadline-alerts";
import { onLearnUs, readLearnUs, REFRESH_MS, saveLearnUs } from "./learnus";
import { dueAlerts, savedLoans } from "./library";

const KEY = "makhakgi.notices.alerted";
const LOAN_KEY = "makhakgi.library.alerted";
const EVERY = 30 * 60000;

type Alerted = { ids: string[] };
const read = (): Alerted | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
};

/** New notices worth a notification since the last check (none on the very first run). */
export function alertsFor(notices: Notice[], prev: Alerted | null) {
  const out: { title: string; body: string; url?: string }[] = [];
  const known = new Set(prev?.ids ?? []);
  const fresh = prev ? notices.filter((n) => !known.has(n.id) && worthAlert(n)) : [];
  if (fresh.length > 3)
    out.push({ title: `새 학교 공지 ${fresh.length}개`, body: fresh.slice(0, 3).map((n) => n.title).join("\n") });
  else fresh.forEach((n) => out.push({ title: "새 공지 · " + n.topics[0], body: n.title, url: n.url }));
  return { out, next: { ids: notices.map((n) => n.id) } };
}

/** Hour of day in Korea. */
export const seoulHour = (now = new Date()) => new Date(now.getTime() + 9 * 3600000).getUTCHours();

export function useDesktopAlerts() {
  useEffect(() => {
    const d = desktop();
    if (!d?.notify) return;
    let stop = false;
    let notices: Notice[] = [];
    const remind = () => {
      const today = seoulToday();
      const settings = readSettings();
      const learnus = learnusDeadlines(readLearnUs().tasks);
      const deadlines = collectDeadlines(notices, readMine(), today, 30, learnus);
      const { out, next } = dueReminders(deadlines, readSent(), today, settings, seoulHour());
      out.forEach((a) => d.notify!(a.title, a.body, a.url));
      writeSent(next);
      d.setTray?.(trayItems(deadlines, today, settings));
    };
    // LearnUs in a hidden window every few hours, with the student's own
    // signed-in session. Signed out: skip quietly until the next round.
    let tried = 0;
    const refreshLearnUs = async () => {
      if (!d.learnusTasks || Date.now() - Math.max(readLearnUs().at, tried) < REFRESH_MS) return;
      tried = Date.now();
      try {
        const r = await d.learnusTasks();
        if (!stop && r.state === "ok" && Array.isArray(r.events)) saveLearnUs(r.events);
      } catch {}
    };
    const check = async () => {
      try {
        const done = JSON.parse(localStorage.getItem(LOAN_KEY) || "[]");
        const loans = dueAlerts(savedLoans(), seoulToday(), Array.isArray(done) ? done : []);
        loans.out.forEach((a) => d.notify!(a.title, a.body));
        localStorage.setItem(LOAN_KEY, JSON.stringify(loans.done));
      } catch {}
      try {
        const r = await fetch("/api/notices");
        const body = await r.json();
        if (stop) return;
        if (Array.isArray(body.notices)) {
          notices = body.notices;
          const { out, next } = alertsFor(notices, read());
          out.forEach((a) => d.notify!(a.title, a.body, a.url));
          localStorage.setItem(KEY, JSON.stringify(next));
        }
      } catch {}
      await refreshLearnUs();
      // Own deadlines still get reminders when the notice feed is down.
      if (!stop) remind();
    };
    check();
    const id = setInterval(check, EVERY);
    const off = onDeadlineSettings(remind);
    const offLearnUs = onLearnUs(remind);
    // Timed LearnUs deadlines need a check closer than every 30 minutes for
    // the "곧 마감" reminder; reminders are local, so this is cheap.
    const tick = setInterval(remind, 10 * 60000);
    return () => {
      stop = true;
      clearInterval(id);
      off();
      offLearnUs();
      clearInterval(tick);
    };
  }, []);
}
