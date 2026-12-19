// New and changed notices since the last look (yonsei-skills watch-yonsei-notices).
// The last seen state is kept on this device only.
import type { Notice } from "./notices";

export type Seen = Record<string, string>;
const KEY = "makhakgi.notices.seen";

const sign = (n: Notice) => n.title.trim() + "\u0000" + n.excerpt.trim().slice(0, 200);

export function diffNotices(seen: Seen | null, notices: Notice[]) {
  if (!seen) return { added: [] as Notice[], changed: [] as Notice[], removed: [] as string[], first: true };
  const ids = new Set(notices.map((n) => n.id));
  return {
    added: notices.filter((n) => !(n.id in seen)),
    changed: notices.filter((n) => n.id in seen && seen[n.id] !== sign(n)),
    removed: Object.keys(seen).filter((id) => !ids.has(id)),
    first: false,
  };
}

export const snapshotOf = (notices: Notice[]): Seen =>
  Object.fromEntries(notices.map((n) => [n.id, sign(n)]));

export function readSeen(): Seen | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null");
  } catch {
    return null;
  }
}
export function writeSeen(notices: Notice[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshotOf(notices)));
  } catch {}
}

// Topics worth a desktop notification for a student near graduation.
export const ALERT_TOPICS = ["장학", "수강", "졸업", "등록·학적"];
export const worthAlert = (n: Notice) => n.topics.some((t) => ALERT_TOPICS.includes(t));
