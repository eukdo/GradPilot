// Bridge to the 막학기 desktop app (desktop/preload.js). On the plain website
// window.yonseiDesktop is missing and every desktop feature stays hidden.
"use client";
import { useEffect, useState } from "react";

export type SchoolCapture = {
  title: string;
  url: string;
  capturedAt: string;
  tables: string[][][];
  text: string;
};
export type SchoolStatus = {
  hasLogin: boolean;
  cookieCount: number;
  openWindows: number;
};
export type DesktopService =
  | "portal"
  | "academic"
  | "attendance"
  | "shuttle"
  | "space"
  | "certificate"
  | "learnus"
  | "library"
  | "librarySeats";

export type SchoolRow = { id?: string; fields: Record<string, string>; text: string };
export type SchoolSection = {
  state: string;
  title?: string;
  url?: string;
  missing?: string;
  rows?: SchoolRow[];
  text?: string;
  courses?: { name: string; url: string }[];
  events?: { name: string; when: string; course: string; url: string }[];
};
export type SearchResult = {
  state: string;
  candidates?: SchoolRow[];
  rows?: SchoolRow[];
  note?: string;
  applied?: Record<string, boolean>;
  filled?: Record<string, unknown>;
  history?: string[];
};
export type BriefingRoute =
  | "portal"
  | "scholarships"
  | "mileage"
  | "classes"
  | "graduation"
  | "graduation_audit"
  | "grades"
  | "learnus"
  | "attendance"
  | "library_seats"
  | "library_loans";

export type YonseiDesktop = {
  version: number;
  open: (target: DesktopService | string, title?: string) => Promise<boolean>;
  status: () => Promise<SchoolStatus>;
  signOut: () => Promise<SchoolStatus>;
  capture: () => Promise<SchoolCapture | null>;
  savePdf: () => Promise<string | null>;
  onCaptured: (cb: (c: SchoolCapture) => void) => () => void;
  read?: (route: BriefingRoute) => Promise<SchoolSection>;
  shuttleSearch?: (req: {
    origin: string;
    date: string;
    destination?: string;
    after?: string;
    before?: string;
    preferred?: string;
  }) => Promise<SearchResult>;
  shuttleHistory?: () => Promise<SearchResult>;
  shuttleAct?: (req: {
    id: string;
    action: "reserve" | "waitlist" | "cancel";
    reason?: string;
  }) => Promise<SearchResult>;
  spaceSearch?: (req: Record<string, string>) => Promise<SearchResult>;
  spacePrepare?: (req: {
    id: string;
    request: Record<string, string>;
  }) => Promise<SearchResult>;
  showWorker?: () => Promise<void>;
  links?: () => Promise<Record<string, string>>;
  notify?: (title: string, body?: string) => Promise<boolean>;
  autoStart?: (on?: boolean) => Promise<boolean>;
};

declare global {
  interface Window {
    yonseiDesktop?: YonseiDesktop;
  }
}

export const desktop = (): YonseiDesktop | null =>
  typeof window !== "undefined" ? (window.yonseiDesktop ?? null) : null;

// The last page the student brought in from a school window. Kept in memory
// only: attendance records are not saved or synced.
let latest: SchoolCapture | null = null;
const listeners = new Set<(c: SchoolCapture | null) => void>();
export function setCapture(c: SchoolCapture | null) {
  latest = c;
  listeners.forEach((l) => l(c));
}

export function useCapture() {
  const [capture, set] = useState<SchoolCapture | null>(latest);
  useEffect(() => {
    listeners.add(set);
    return () => void listeners.delete(set);
  }, []);
  return [capture, setCapture] as const;
}

/** Subscribe once at the app root; calls onArrive when a school page is sent in. */
export function useDesktopCaptures(onArrive: () => void) {
  useEffect(() => {
    const d = desktop();
    if (!d) return;
    return d.onCaptured((c) => {
      setCapture(c);
      onArrive();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function useIsDesktop() {
  const [on, set] = useState(false);
  useEffect(() => set(!!desktop()), []);
  return on;
}
