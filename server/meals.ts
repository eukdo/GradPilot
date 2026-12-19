import {
  DORM_BOARD,
  parseMenuImages,
  parseMenuList,
  pickMenu,
  type WeeklyMenu,
} from "@/lib/meals";
import { seoulToday } from "@/lib/notices";

let freshUntil = 0,
  cached: WeeklyMenu | undefined,
  pending: Promise<WeeklyMenu> | null = null;

async function page(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    headers: { Accept: "text/html" },
  });
  if (!response.ok) throw Error("Menu unavailable");
  const html = await response.text();
  if (html.length > 3_000_000) throw Error("Page too large");
  return html;
}

/** This week's 무악학사 menu post and its images, cached for an hour per instance. */
export async function weeklyMenu() {
  if (cached && freshUntil > Date.now()) return cached;
  if (pending) return pending;
  pending = (async () => {
    const post = pickMenu(parseMenuList(await page(DORM_BOARD)), seoulToday());
    if (!post) throw Error("No menu post");
    const images = parseMenuImages(await page(post.url));
    cached = { ...post, images, checked: new Date().toISOString() };
    freshUntil = Date.now() + 60 * 60000;
    return cached;
  })();
  try {
    return await pending;
  } finally {
    pending = null;
  }
}
