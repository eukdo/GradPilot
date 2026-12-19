// School services the desktop app may open in its own Yonsei window.
// Addresses follow lib/yonsei-links.ts and the yonsei-skills (MIT) service
// catalogue. Every school window shares one logged-in browser profile.
"use strict";

const SERVICES = {
  portal: {
    label: "연세포털",
    url: "https://portal.yonsei.ac.kr/ui/index.html",
  },
  academic: {
    label: "학사정보시스템",
    url: "https://underwood1.yonsei.ac.kr/passni/spLogin.jsp?locale=ko",
  },
  attendance: { label: "전자출결", url: "https://ysrollbook.yonsei.ac.kr/" },
  shuttle: {
    label: "국제캠 셔틀",
    url: "https://underwood1.yonsei.ac.kr/passni/spLogin.jsp?returnUrl=L2NvbS9sZ2luL1Nzb0N0ci9pbml0RXh0UGFnZVdvcmsuZG8%2FbGluaz1zaHV0dGxl&locale=ko",
  },
  space: { label: "공간대관", url: "https://space.yonsei.ac.kr/" },
  // Free 인터넷즉시발급 starts inside the logged-in portal (인터넷증명서 menu).
  certificate: {
    label: "인터넷증명서",
    url: "https://portal.yonsei.ac.kr/ui/index.html",
  },
  learnus: { label: "LearnUs", url: "https://ys.learnus.org/" },
  library: { label: "도서관", url: "https://library.yonsei.ac.kr/" },
  librarySeats: { label: "도서관 좌석", url: "https://library.yonsei.ac.kr/relation/seat" },
};

// Hosts a school window may show. Anything else goes to the system browser.
const SCHOOL_HOSTS = ["yonsei.ac.kr", "learnus.org"];

function isSchoolUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  const h = u.hostname.toLowerCase();
  return SCHOOL_HOSTS.some((d) => h === d || h.endsWith("." + d));
}

module.exports = { SERVICES, SCHOOL_HOSTS, isSchoolUrl };
