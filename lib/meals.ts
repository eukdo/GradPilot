/** 무악학사(신촌 기숙사) 식당 주간식단, posted weekly as images on the dorm board. */
export const DORM_BASE = "https://dorm.yonsei.ac.kr";
export const DORM_BOARD = DORM_BASE + "/board/?id=foodbus";
/** The school's own cafeteria menu page (학생회관 등). */
export const MENU_LINKS = {
  campus: "https://www.yonsei.ac.kr/_custom/yonsei/m/menu.jsp",
  coop: "https://www.yonseicoop.co.kr/?act=info.page&seq=16",
  dorm: DORM_BOARD,
};

export type MenuPost = {
  idx: string;
  title: string;
  url: string;
  /** Inclusive YYYY-MM-DD range read from the title, when it has one. */
  from?: string;
  until?: string;
};

export type WeeklyMenu = MenuPost & { images: string[]; checked: string };

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const pad = (n: number | string) => String(n).padStart(2, "0");

/** "(2026. 12. 21. ~ 12. 24.)" → from/until. A range may cross into January. */
export function menuRange(title: string) {
  const m = title.match(
    /(\d{4})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*[~∼-]\s*(?:(\d{4})\s*\.\s*)?(\d{1,2})\s*\.\s*(\d{1,2})/,
  );
  if (!m) return {};
  const [, y, m1, d1, y2, m2, d2] = m;
  const endYear = y2 ? +y2 : +m2 < +m1 ? +y + 1 : +y;
  return {
    from: `${y}-${pad(m1)}-${pad(d1)}`,
    until: `${endYear}-${pad(m2)}-${pad(d2)}`,
  };
}

/** Weekly menu posts on the board list page, newest first as listed. */
export function parseMenuList(html: string): MenuPost[] {
  const out: MenuPost[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*href=["']([^"']*mode=V[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const [, href, inner] of html.matchAll(re)) {
    const link = href.replace(/&amp;/g, "&");
    const idx = link.match(/[?&]idx=(\d+)/)?.[1];
    if (!idx || !/[?&]id=foodbus\b/.test(link) || seen.has(idx)) continue;
    const title = decode(inner);
    if (!/주간\s*식단/.test(title)) continue;
    seen.add(idx);
    out.push({
      idx,
      title,
      url: `${DORM_BASE}/board/?mode=V&idx=${idx}&id=foodbus`,
      ...menuRange(title),
    });
  }
  return out;
}

/** Menu images in a post, as absolute URLs. */
export function parseMenuImages(html: string): string[] {
  const out = new Set<string>();
  for (const [, src] of html.matchAll(/<img\b[^>]*src=["']([^"']+)["']/gi)) {
    if (!/\/editorFile\//.test(src) || !/\.(jpe?g|png|gif|webp)(\?|$)/i.test(src))
      continue;
    out.add(new URL(src.replace(/&amp;/g, "&"), DORM_BASE + "/").href);
  }
  return [...out];
}

/** The post for `today` (YYYY-MM-DD): its range covers today, else the next week's, else the newest. */
export function pickMenu(posts: MenuPost[], today: string) {
  return (
    posts.find((p) => p.from && p.until && p.from <= today && today <= p.until) ??
    posts
      .filter((p) => p.from && p.from > today)
      .sort((a, b) => a.from!.localeCompare(b.from!))[0] ??
    posts[0]
  );
}
