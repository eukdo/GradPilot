// A memo of certificates the owner issued (when, which, free or paid, where
// it went). Kept on this device only; the documents themselves are not stored.
export type CertKind = "무료 출력" | "전자증명서";
export type CertEntry = {
  id: string;
  date: string; // YYYY-MM-DD
  type: string;
  lang: "국문" | "영문";
  kind: CertKind;
  copies: number;
  to: string;
};

export const CERT_TYPES = [
  "재학증명서",
  "성적증명서",
  "졸업예정증명서",
  "졸업증명서",
  "휴학증명서",
  "수료증명서",
];

const KEY = "makhakgi.certificates";

export function parseLog(raw: string | null): CertEntry[] {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v)
      ? v.filter((e) => e && typeof e.date === "string" && typeof e.type === "string")
      : [];
  } catch {
    return [];
  }
}

/** Newest first, then by type for a stable order. */
export const sortLog = (log: CertEntry[]) =>
  [...log].sort((a, b) => b.date.localeCompare(a.date) || a.type.localeCompare(b.type));

export function readLog(): CertEntry[] {
  try {
    return sortLog(parseLog(localStorage.getItem(KEY)));
  } catch {
    return [];
  }
}
export function writeLog(log: CertEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(sortLog(log)));
  } catch {}
}
