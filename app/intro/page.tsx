"use client";
import { Logo } from "@/components/ui";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { hasSession, mayHaveSession } from "@/lib/storage";
import "./intro.css";
export default function Intro() {
  const [checking, check] = useState(false);
  useEffect(() => {
    // Signed-in visitors go straight to the dashboard. Links from inside the
    // app add ?about so the intro can still be opened on purpose.
    if (new URLSearchParams(location.search).has("about")) return;
    if (!mayHaveSession()) return;
    check(true);
    let active = true;
    void hasSession().then((signed) => {
      if (!active) return;
      if (signed) location.replace("/");
      else check(false);
    });
    return () => {
      active = false;
    };
  }, []);
  if (checking) return <div className="intro" aria-busy="true" />;
  return (
    <div className="intro">
      <header className="split">
        <a href="/">
          <Logo />
        </a>
        <div className="row">
          <a className="btn" href="/#login">
            계정 및 백업
          </a>
          <a className="btn primary" href="/#start">
            시작하기
          </a>
        </div>
      </header>
      <main>
        <section className="intro-copy">
          <div className="intro-bars" aria-hidden>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <i key={n} style={{ height: 14 + n * 7 }} />
            ))}
          </div>
          <h1>
            <mark>막학기</mark>까지 남은 학점과
            <br />
            다음 학기 계획을 한눈에
          </h1>
          <p>
            성적표를 등록하고 남은 요건을 확인하세요.
            <br />
            수강 계획을 바꿔 보며 졸업 시점과 예상 평점을 비교할 수 있습니다.
          </p>
          <div className="row">
            <a href="/#start" className="btn primary">
              무료로 시작하기 <ArrowRight />
            </a>
            <a href="/" className="btn">
              대시보드 열기
            </a>
          </div>
        </section>
        <section className="steps">
          {[
            [
              "성적표 가져오기",
              "PDF, 사진, Excel, CSV를 브라우저에서 읽습니다. 과목과 성적을 검토한 뒤 저장하세요.",
            ],
            [
              "졸업요건 확인하기",
              "영역별 인정 과목과 남은 필수 과목을 확인하세요. 기준이 불확실한 항목은 따로 표시합니다.",
            ],
            [
              "학기별 계획 세우기",
              "AI가 관심 분야와 이수 기록을 바탕으로 추천한 과목을 검토하고 학기별 계획을 저장하세요.",
            ],
          ].map(([title, info], i) => (
            <div key={title}>
              <strong>{i + 1}단계</strong>
              <h2>{title}</h2>
              <p>{info}</p>
            </div>
          ))}
        </section>
        <footer className="split wrap">
          <p className="muted">
            연세대학교 신촌캠퍼스 전 학과 · 성적 관리, 교양·전공 검색, 학기
            계획을 지원합니다. 2022~2026학번은 학과별 학점 기준과 AI 수강 설계를
            이용할 수 있습니다. 학과별 추가 요건은 별도 확인이 필요합니다.
          </p>
          <a className="btn" href="/">
            시작하기
          </a>
        </footer>
      </main>
    </div>
  );
}
