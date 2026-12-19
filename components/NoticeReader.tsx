"use client";
// 휴대폰에서 학부 게시판 공지를 열면 학교 페이지 대신 이 리더로 보여 준다.
// 학교 페이지는 본문 폭이 960px로 고정돼 아이폰에서 오른쪽이 잘리고 축소도 안 된다.
import { useEffect, useState } from "react";
import { ArrowUpRight, Paperclip } from "lucide-react";
import { Modal } from "@/components/ui";
import { boardArticleUrl, type BoardArticle } from "@/lib/board-article";
import { desktop } from "@/lib/desktop";
import "./notice-reader.css";

const PHONE = "(max-width: 1060px)";

type State =
  | { url: string; title: string; status: "loading" }
  | { url: string; title: string; status: "error" }
  | { url: string; title: string; status: "ready"; article: BoardArticle };

/** Mount once. Catches taps on department notice links on phone-width screens. */
export function NoticeReaderHost() {
  const [state, setState] = useState<State | null>(null);

  useEffect(() => {
    if (desktop()) return;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!window.matchMedia(PHONE).matches) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement)) return;
      // Links inside the reader itself open normally.
      if (a.closest(".notice-reader")) return;
      const url = boardArticleUrl(a.href);
      if (!url) return;
      e.preventDefault();
      const title =
        a.querySelector("b")?.textContent?.trim() || a.textContent?.trim() || "공지";
      setState({ url, title, status: "loading" });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const url = state?.url;
  useEffect(() => {
    if (!url) return;
    let live = true;
    fetch("/api/notices/article?url=" + encodeURIComponent(url))
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((article: BoardArticle) => {
        if (live)
          setState((s) => (s?.url === url ? { ...s, status: "ready", article } : s));
      })
      .catch(() => {
        if (live) setState((s) => (s?.url === url ? { ...s, status: "error" } : s));
      });
    return () => {
      live = false;
    };
  }, [url]);

  if (!state) return null;
  const article = state.status === "ready" ? state.article : null;
  return (
    <Modal title="공지" tall close={() => setState(null)}>
      <article className="notice-reader">
        <h1>{article?.title || state.title}</h1>
        {article && (
          <p className="notice-reader-meta">
            {[article.author, article.date].filter(Boolean).join(" · ")}
          </p>
        )}
        {state.status === "loading" && <p className="muted">불러오는 중…</p>}
        {state.status === "error" && (
          <p className="muted">
            공지 본문을 불러오지 못했어요. 아래 원문 보기로 학교 페이지에서 열어 주세요.
          </p>
        )}
        {article && (
          <div
            className="notice-reader-body"
            // Sanitized on the server: allowlisted tags, no styles or scripts.
            dangerouslySetInnerHTML={{ __html: article.html }}
          />
        )}
        {article && article.files.length > 0 && (
          <ul className="notice-reader-files">
            {article.files.map((f) => (
              <li key={f.url}>
                <a href={f.url} target="_blank" rel="noreferrer">
                  <Paperclip size={15} />
                  <span>{f.name}</span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <a
          className="notice-reader-source"
          href={state.url}
          target="_blank"
          rel="noreferrer"
        >
          학교 홈페이지에서 원문 보기 <ArrowUpRight size={15} />
        </a>
      </article>
    </Modal>
  );
}
