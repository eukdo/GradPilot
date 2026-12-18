// "어디서 해?" finder for portal services (yonsei-skills open-yonsei-service,
// portal link catalogue 2026-07). Sinchon routes plus common ones. The
// desktop app swaps in the portal's current address for each key.
export type PortalService = {
  label: string;
  key: string;
  aliases: string[];
  url?: string;
};

export const PORTAL = "https://portal.yonsei.ac.kr/ui/index.html";

export const PORTAL_SERVICES: PortalService[] = [
  { label: "학사정보시스템", key: "LK001_A", aliases: ["학사", "등록금", "장학", "휴학", "복학", "전공", "성적", "졸업", "졸업사정", "학적"], url: "https://underwood1.yonsei.ac.kr/passni/spLogin.jsp?locale=ko" },
  { label: "학부 수강신청", key: "LK002_A", aliases: ["수강신청", "학부 수강", "마일리지"], url: "https://ysweb.yonsei.ac.kr/com/lgin/SsoCtr/initPageWork.do?univDivCd=facly" },
  { label: "수강편람조회", key: "LK004_A", aliases: ["수강편람", "강의계획서", "과목 검색", "실라버스"], url: "https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?link=handbList&locale=ko" },
  { label: "성적평가조회", key: "LK005_A", aliases: ["이번 학기 성적", "성적 평가", "강의평가"] },
  { label: "LearnUs", key: "LK006_A", aliases: ["런어스", "온라인강의", "과제", "강의자료", "동영상"], url: "https://ys.learnus.org/" },
  { label: "전자출결", key: "LK010_A", aliases: ["출결", "출석", "결석", "지각"], url: "https://ysrollbook.yonsei.ac.kr/" },
  { label: "인터넷증명서", key: "LK011_A", aliases: ["증명서", "재학증명서", "성적증명서", "졸업예정증명서", "졸업증명서"] },
  { label: "웹메일", key: "LK012_A", aliases: ["메일", "연세메일", "이메일"] },
  { label: "공간대관시스템", key: "LK016_A", aliases: ["공간", "대관", "강의실 예약", "스터디룸 예약", "동아리방"], url: "https://space.yonsei.ac.kr/" },
  { label: "학생증발급", key: "LK020_A", aliases: ["학생증", "신분증", "재발급"] },
  { label: "신촌 IT서비스", key: "LK013_S", aliases: ["IT 도움", "와이파이", "소프트웨어", "eduroam", "vpn", "오피스"], url: "https://yis.yonsei.ac.kr/ics/index.do" },
  { label: "국제캠퍼스 셔틀버스", key: "LK014_S", aliases: ["셔틀", "국제캠 셔틀", "송도 셔틀", "버스"] },
  { label: "학술문화처 도서관", key: "LK021_S", aliases: ["도서관", "도서 대출", "연장", "좌석", "열람실", "스터디룸"] },
  { label: "커리어연세", key: "LK050_A", aliases: ["취업", "커리어", "멘토링", "진로 상담", "채용", "인턴"] },
  { label: "상담센터", key: "LK024_S", aliases: ["심리상담", "상담 예약", "자가진단", "상담"] },
  { label: "리더십센터", key: "LK025_S", aliases: ["리더십", "리더십 마일리지"] },
  { label: "각종 신청서양식 모음", key: "LK023_S", aliases: ["신청서", "서식", "양식"] },
];

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** Best matches for a plain-language request, most specific first. */
export function findServices(query: string, list = PORTAL_SERVICES) {
  const q = squash(query);
  if (!q) return list;
  const scored = list
    .map((s) => {
      let score = 0;
      if (squash(s.label).includes(q) || q.includes(squash(s.label))) score = 3;
      for (const a of s.aliases) {
        const k = squash(a);
        if (q.includes(k)) score = Math.max(score, 2 + k.length / 100);
        else if (k.includes(q)) score = Math.max(score, 1);
      }
      return { s, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.map((x) => x.s);
}
