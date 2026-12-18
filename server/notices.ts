import {
  NOTICE_RSS,
  parseNoticeRss,
  withDates,
  type Notice,
} from "@/lib/notices";

let freshUntil = 0,
  cached: { notices: Notice[]; checked: string } | undefined,
  pending: Promise<{ notices: Notice[]; checked: string }> | null = null;

/** The public Yonsei notice RSS, cached for 20 minutes per instance. */
export async function yonseiNotices() {
  if (cached && freshUntil > Date.now()) return cached;
  if (pending) return pending;
  pending = (async () => {
    const response = await fetch(NOTICE_RSS, {
      signal: AbortSignal.timeout(8000),
      redirect: "error",
      headers: { Accept: "application/rss+xml, application/xml, text/xml" },
    });
    if (!response.ok) throw Error("Notices unavailable");
    const xml = await response.text();
    if (xml.length > 2_000_000) throw Error("Feed too large");
    const notices = parseNoticeRss(xml).map(withDates);
    if (!notices.length) throw Error("Empty feed");
    cached = { notices, checked: new Date().toISOString() };
    freshUntil = Date.now() + 20 * 60000;
    return cached;
  })();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
