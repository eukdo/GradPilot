// 전기전자공학부 게시판 글을 휴대폰 폭에 맞게 다시 보여 주기 위한 파서.
// 학교 페이지는 본문에 width:960px 같은 고정 폭이 박혀 있어 아이폰에서 오른쪽이
// 잘리고 확대·축소로도 볼 수 없다. 본문만 꺼내 허용된 태그·속성만 남긴다.
import { EE_BOARDS, EE_ORIGIN } from "./boards";

export type BoardArticle = {
  title: string;
  date: string;
  author: string;
  /** Sanitized body HTML: allowlisted tags, no styles, no scripts. */
  html: string;
  files: { name: string; url: string }[];
  url: string;
};

/** The canonical article URL for an ee.yonsei.ac.kr board post, or null. */
export function boardArticleUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.host !== new URL(EE_ORIGIN).host) return null;
  const board = EE_BOARDS.find((b) => b.path === u.pathname);
  const no = u.searchParams.get("articleNo");
  if (!board || u.searchParams.get("mode") !== "view" || !/^\d{1,12}$/.test(no ?? ""))
    return null;
  return EE_ORIGIN + board.path + "?mode=view&articleNo=" + no;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lsquo;|&rsquo;/g, "'")
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");
const text = (html: string) =>
  decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const attr = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const BLOCK = new Set([
  "p", "div", "br", "hr", "ul", "ol", "li", "blockquote",
  "h1", "h2", "h3", "h4", "h5", "h6",
  "table", "thead", "tbody", "tfoot", "tr", "td", "th", "caption",
  "strong", "b", "em", "i", "u", "s", "sup", "sub", "a", "img",
]);
const VOID = new Set(["br", "hr", "img"]);
const DROP_WITH_CONTENT =
  /<(script|style|iframe|object|embed|noscript|template|form|button|select|textarea|svg|math)\b[\s\S]*?<\/\1\s*>/gi;
const IMG_DATA = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;

/** Absolute http(s) URL resolved against the article, or null. */
function safeUrl(raw: string, base: string): string | null {
  const v = decode(raw).trim();
  if (/^mailto:[^\s<>"]+$/i.test(v)) return v;
  try {
    const u = new URL(v, base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function attrs(raw: string) {
  const out: Record<string, string> = {};
  for (const m of raw.matchAll(/([a-zA-Z-:]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/g)) {
    const v = m[2];
    out[m[1].toLowerCase()] = v[0] === '"' || v[0] === "'" ? v.slice(1, -1) : v;
  }
  return out;
}

/** Keep only allowlisted tags and safe attributes; everything else is unwrapped. */
export function sanitizeBody(html: string, base: string): string {
  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(DROP_WITH_CONTENT, "")
    // The pasted copy of the page's own "게시글 내용" label.
    .replace(/<dt\b[^>]*>[\s\S]*?<\/dt>/gi, "");
  let out = "";
  let last = 0;
  for (const m of cleaned.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>/g)) {
    out += cleaned.slice(last, m.index).replace(/</g, "&lt;");
    last = m.index! + m[0].length;
    const close = m[1] === "/";
    const tag = m[2].toLowerCase();
    if (!BLOCK.has(tag)) continue;
    if (close) {
      if (!VOID.has(tag)) out += "</" + tag + ">";
      continue;
    }
    const a = attrs(m[3]);
    if (tag === "img") {
      const src = a.src ?? "";
      const ok = IMG_DATA.test(src) ? src.replace(/\s+/g, "") : safeUrl(src, base);
      if (ok)
        out += '<img src="' + attr(ok) + '" alt="' + attr(decode(a.alt ?? "")) + '" loading="lazy">';
      continue;
    }
    if (tag === "a") {
      const href = a.href ? safeUrl(a.href, base) : null;
      out += href
        ? '<a href="' + attr(href) + '" target="_blank" rel="noreferrer">'
        : "<a>";
      continue;
    }
    if (tag === "td" || tag === "th") {
      let extra = "";
      for (const k of ["colspan", "rowspan"])
        if (/^\d{1,2}$/.test(a[k] ?? "")) extra += " " + k + '="' + a[k] + '"';
      out += "<" + tag + extra + ">";
      continue;
    }
    out += "<" + tag + ">";
  }
  out += cleaned.slice(last).replace(/</g, "&lt;");
  return out
    .replace(/(<p>\s*(<br>\s*)*<\/p>\s*){2,}/g, "<p><br></p>")
    .trim();
}

const box = (html: string, from: number) => {
  const dd = html.indexOf("<dd", from);
  if (dd < 0) return "";
  const start = html.indexOf(">", dd) + 1;
  return html.slice(start, html.indexOf("</dd>", start));
};

/** Title, date, author, body and attachments from an article page. */
export function parseBoardArticle(html: string, url: string): BoardArticle {
  const wrap = html.indexOf("board-write-wrap");
  if (wrap < 0) throw Error("Not an article page");
  const titleAt = html.indexOf("board-write-box-v01", wrap);
  const title = text(box(html, titleAt));
  const metas = [...html.slice(wrap).matchAll(/board-write-box-v02[\s\S]*?<dt>([\s\S]*?)<\/dt>\s*<dd>([\s\S]*?)<\/dd>/g)].map(
    (m) => [text(m[1]), text(m[2])],
  );
  const date = (metas.find(([k]) => k.includes("작성일"))?.[1] ?? "").replace(/\./g, "-");
  const author = metas.find(([k]) => k.includes("작성자"))?.[1] ?? "";

  const bodyAt = html.indexOf("board-write-box-v03", wrap);
  const ddAt = html.indexOf("<dd", bodyAt);
  const start = html.indexOf(">", ddAt) + 1;
  const filesAt = html.lastIndexOf('<dl class="board-write-box board-write-box-v01"');
  const btnAt = html.indexOf("btn-wrap", start);
  const end =
    filesAt > start ? filesAt : btnAt > start ? btnAt : html.length;
  const raw = bodyAt < 0 ? "" : html.slice(start, end);

  const files =
    filesAt > start
      ? [
          ...html
            .slice(filesAt, btnAt > filesAt ? btnAt : undefined)
            .matchAll(/<a\b[^>]*class="file-down-btn[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g),
        ].flatMap((m) => {
          const href = safeUrl(m[1], url);
          return href ? [{ name: text(m[2]), url: href }] : [];
        })
      : [];
  return { title, date, author, html: sanitizeBody(raw, url), files, url };
}
