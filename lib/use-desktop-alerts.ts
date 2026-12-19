"use client";
// Desktop app only: while it runs in the tray, check school notices every
// 30 minutes and raise a system notification for new 장학·수강·졸업·학적
// notices, for deadlines that end tomorrow, and for library books due
// tomorrow (from the last 도서관 대출현황 read).
import { useEffect } from "react";
import { desktop } from "./desktop";
import { seoulToday, upcoming, type Notice } from "./notices";
import { worthAlert } from "./notice-watch";
import { dueAlerts, savedLoans } from "./library";

const KEY = "makhakgi.notices.alerted";
const LOAN_KEY = "makhakgi.library.alerted";
const EVERY = 30 * 60000;

type Alerted = { ids: string[]; deadlines: string[] };
const read = (): Alerted | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
};

export function alertsFor(notices: Notice[], prev: Alerted | null, today: string) {
  const out: { title: string; body: string }[] = [];
  const known = new Set(prev?.ids ?? []);
  const fresh = prev ? notices.filter((n) => !known.has(n.id) && worthAlert(n)) : [];
  if (fresh.length > 3)
    out.push({ title: `새 학교 공지 ${fresh.length}개`, body: fresh.slice(0, 3).map((n) => n.title).join("\n") });
  else fresh.forEach((n) => out.push({ title: "새 공지 · " + n.topics[0], body: n.title }));
  const done = new Set(prev?.deadlines ?? []);
  const tomorrow = upcoming(notices, today, 1).filter((u) => u.left === 1 && !done.has(u.notice.id + u.date));
  tomorrow.forEach((u) => out.push({ title: "내일 마감", body: u.notice.title }));
  const next: Alerted = {
    ids: notices.map((n) => n.id),
    deadlines: [...done, ...tomorrow.map((u) => u.notice.id + u.date)].slice(-200),
  };
  return { out, next };
}

export function useDesktopAlerts() {
  useEffect(() => {
    const d = desktop();
    if (!d?.notify) return;
    let stop = false;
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
        if (stop || !Array.isArray(body.notices)) return;
        const { out, next } = alertsFor(body.notices, read(), seoulToday());
        out.forEach((a) => d.notify!(a.title, a.body));
        localStorage.setItem(KEY, JSON.stringify(next));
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
