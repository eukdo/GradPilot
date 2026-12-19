import {
  NOTICE_RSS,
  parseNoticeRss,
  withDates,
  type Notice,
} from "@/lib/notices";
import { EE_BOARDS, boardUrl, parseBoardList } from "@/lib/boards";

type Feed = { notices: Notice[]; checked: string };
const caches = new Map<
  string,
  { until: number; value?: Feed; pending?: Promise<Feed> }
>();

/** One feed, cached for 20 minutes per instance; concurrent calls share a fetch. */
async function cached(key: string, load: () => Promise<Notice[]>) {
  const c = caches.get(key) ?? { until: 0 };
  caches.set(key, c);
  if (c.value && c.until > Date.now()) return c.value;
  c.pending ??= load()
    .then((notices) => {
      c.value = { notices, checked: new Date().toISOString() };
      c.until = Date.now() + 20 * 60000;
      return c.value;
    })
    .finally(() => (c.pending = undefined));
  return c.pending;
}

async function get(url: string, accept: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    headers: { Accept: accept },
  });
  if (!response.ok) throw Error("Board unavailable");
  const body = await response.text();
  if (body.length > 2_000_000) throw Error("Feed too large");
  return body;
}

/** The public Yonsei notice RSS. */
export function yonseiNotices() {
  return cached("yonsei", async () => {
    const xml = await get(
      NOTICE_RSS,
      "application/rss+xml, application/xml, text/xml",
    );
    const notices = parseNoticeRss(xml).map(withDates);
    if (!notices.length) throw Error("Empty feed");
    return notices;
  });
}

/** 전기전자공학부 학사공지·채용정보 list pages. Each board can fail alone. */
export async function departmentNotices() {
  const results = await Promise.allSettled(
    EE_BOARDS.map((b) =>
      cached(b.id, async () => {
        const list = parseBoardList(
          await get(boardUrl(b.path), "text/html"),
          b,
        );
        if (!list.length) throw Error("Empty board");
        return list;
      }),
    ),
  );
  return {
    notices: results.flatMap((r) =>
      r.status === "fulfilled" ? r.value.notices : [],
    ),
    failed: EE_BOARDS.filter((_, i) => results[i].status === "rejected").map(
      (b) => b.id,
    ),
  };
}

/** The university feed (required) plus department boards (best effort). */
export async function allNotices() {
  const [main, dept] = await Promise.all([
    yonseiNotices(),
    departmentNotices(),
  ]);
  return {
    notices: [...main.notices, ...dept.notices].sort((a, b) =>
      b.published.localeCompare(a.published),
    ),
    checked: main.checked,
    failed: dept.failed,
  };
}
