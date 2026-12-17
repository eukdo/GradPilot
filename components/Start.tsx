import {
  BookOpen,
  CalendarRange,
  ChevronRight,
  FileUp,
  School,
  ShieldCheck,
  Plus,
  ArchiveRestore,
} from "lucide-react";
import { Button } from "./ui";
import { evaluate } from "@/lib/engine";
import type { Profile } from "@/lib/types";
import "./start.css";
export default function Start({
  profile: p,
  go,
  setup,
  account,
}: {
  profile: Profile;
  go: (page: number, task?: string) => void;
  setup: () => void;
  account: () => void;
}) {
  const results = evaluate(p, []);
  const required = results.filter(
    (r) =>
      r.verified &&
      ["total", "major", "core", "required", "elective", "upper"].includes(
        r.id,
      ),
  );
  return (
    <div className="start-page">
      <h1>학업 대시보드</h1>
      <button className="split school-line" onClick={setup}>
        <span className="row">
          <School size={19} />
          {p.school} ·{" "}
          {p.department === "학과 미설정"
            ? "학과와 학번을 선택하세요"
            : p.department + " · " + p.year + "학번 · " + p.track}
        </span>
        <span className="row">
          학적 설정
          <ChevronRight size={15} />
        </span>
      </button>
      <section className="panel welcome">
        <div className="start-mark">
          <FileUp size={27} />
        </div>
        <h2>이수 내역을 등록해 보세요</h2>
        <p>
          남은 필수 과목과 학점을 확인하고, 관심 분야에 맞춰 다음 학기를
          계획하세요.
        </p>
        <div className="row wrap">
          <Button onClick={() => go(2, "import")}>
            <FileUp />
            성적표 가져오기
          </Button>
          <Button variant="outline" onClick={() => go(2, "add")}>
            <Plus />
            과목 추가
          </Button>
        </div>
        <small className="row">
          <ShieldCheck size={15} />
          전체 학기 붙여넣기 · 최대 12개 파일 동시 선택 · 기기 내 분석
        </small>
      </section>
      <div className="start-bottom">
        <section className="panel">
          <div className="split">
            <h2>졸업 기준</h2>
            <button className="more" onClick={() => go(1)}>
              전체 보기
              <ChevronRight size={16} />
            </button>
          </div>
          {required.length ? (
            required.map((r) => (
              <div key={r.id} className="split rule-info">
                <span>{r.title}</span>
                <b>{r.required}학점</b>
              </div>
            ))
          ) : (
            <p className="muted mt-5">
              학과와 입학년도에 따라 졸업 기준이 달라집니다. 학적 설정에서 자동
              판정 지원 여부를 확인하세요.
            </p>
          )}
        </section>
        <section className="panel">
          <h2>바로가기</h2>
          {[
            [
              CalendarRange,
              required.length ? "AI 수강 설계" : "학기별 계획",
              required.length
                ? "관심 분야와 학점 한도로 계획 만들기"
                : "학기별 수강 과목과 학점 정리하기",
              () => go(3, required.length ? "ai" : ""),
            ],
            [
              BookOpen,
              "과목 탐색",
              "2022–2026 교양과 전공 과목 찾기",
              () => {
                location.hash = "explore/history";
              },
            ],
            [
              ArchiveRestore,
              "백업 복원",
              "이전에 저장한 학업 기록 불러오기",
              account,
            ],
          ]
            .map((x) => x as [typeof CalendarRange, string, string, () => void])
            .map(([Icon, title, sub, act]) => (
              <button key={title} className="start-link" onClick={act}>
                <Icon size={20} />
                <span>
                  {title}
                  <small>{sub}</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
        </section>
      </div>
    </div>
  );
}
