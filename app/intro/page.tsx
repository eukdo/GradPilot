"use client";
import { Logo } from "@/components/ui";
import { LegalFooter } from "@/components/LegalFooter";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { hasSession, mayHaveSession } from "@/lib/storage";
import {
  supportedSchools as supported,
  supportedYears as years,
} from "@/lib/schools/meta";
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
            성적표를 등록하면 남은 요건이 바로 보입니다.
            <br />
            계획을 바꿔 가며 졸업 시점과 평점을 비교하세요.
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
              "PDF, 사진, Excel, CSV를 브라우저에서 읽고 검토한 과목만 저장합니다.",
            ],
            [
              "졸업요건 확인하기",
              "영역별 인정 과목과 남은 필수 과목을 보여 주고, 불확실한 기준은 따로 표시합니다.",
            ],
            [
              "학기별 계획 세우기",
              "관심 분야와 이수 기록에 맞춰 AI가 추천한 과목으로 학기별 계획을 세웁니다.",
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
            {supported} 전 학과 지원 · 졸업 기준 자동 판정과 AI 수강 설계는{" "}
            {years}학번 대상입니다.
          </p>
          <a className="btn" href="/">
            시작하기
          </a>
        </footer>
      </main>
      <LegalFooter className="intro-legal" />
    </div>
  );
}
