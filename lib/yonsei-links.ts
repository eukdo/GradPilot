// Official Yonsei services, opened in a new tab. Addresses checked against
// the yonsei-skills service catalogue (2026-07) and the school's own sites.
export type YonseiLink = {
  label: string;
  hint: string;
  url: string;
  group: "학사" | "수업" | "생활" | "공지";
};
export const YONSEI_LINKS: YonseiLink[] = [
  {
    group: "학사",
    label: "연세포털",
    hint: "증명서 · 학생증 · 각종 신청",
    url: "https://portal.yonsei.ac.kr/ui/index.html",
  },
  {
    group: "학사",
    label: "학사정보시스템",
    hint: "성적 · 졸업자가진단 · 장학",
    url: "https://underwood1.yonsei.ac.kr/passni/spLogin.jsp?locale=ko",
  },
  {
    group: "학사",
    label: "수강신청",
    hint: "학부 수강신청 · 마일리지",
    url: "https://ysweb.yonsei.ac.kr/com/lgin/SsoCtr/initPageWork.do?univDivCd=facly",
  },
  {
    group: "수업",
    label: "수강편람",
    hint: "개설 과목 · 강의계획서",
    url: "https://underwood1.yonsei.ac.kr/com/lgin/SsoCtr/initExtPageWork.do?link=handbList&locale=ko",
  },
  {
    group: "수업",
    label: "LearnUs",
    hint: "강의 자료 · 과제 · 동영상",
    url: "https://ys.learnus.org/",
  },
  {
    group: "수업",
    label: "전자출결",
    hint: "출석 현황 확인",
    url: "https://ysrollbook.yonsei.ac.kr/",
  },
  {
    group: "생활",
    label: "공간대관",
    hint: "강의실 · 스터디룸 예약",
    url: "https://space.yonsei.ac.kr/",
  },
  {
    group: "생활",
    label: "국제캠 셔틀",
    hint: "신촌↔국제 셔틀 예약",
    url: "https://underwood1.yonsei.ac.kr/passni/spLogin.jsp?returnUrl=L2NvbS9sZ2luL1Nzb0N0ci9pbml0RXh0UGFnZVdvcmsuZG8%2FbGluaz1zaHV0dGxl&locale=ko",
  },
  {
    group: "공지",
    label: "대학 공지사항",
    hint: "학사 · 장학 · 행사 전체 공지",
    url: "https://www.yonsei.ac.kr/sc/254/subview.do",
  },
  {
    group: "공지",
    label: "신촌 IT 공지",
    hint: "포털 · 와이파이 점검 안내",
    url: "https://yis.yonsei.ac.kr/ics/help/notice.do",
  },
];
