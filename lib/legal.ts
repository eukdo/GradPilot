// 사업자·운영자 정보. 값이 정해지면 여기만 바꾸면 개인정보처리방침,
// 이용약관, 하단 사업자 정보 표시에 모두 반영됩니다. 대괄호로 시작하는
// 값은 아직 정하지 않은 자리표시자입니다.
export const legal = {
  service: "GradPilot", // 가칭
  operator: "[상호]",
  representative: "[대표자 이름]",
  businessNumber: "[사업자등록번호]",
  mailOrderNumber: "[통신판매업 신고번호]",
  address: "[사업장 주소]",
  contact: "[문의 이메일]",
  effective: "2026년 12월 [일]",
  proPrice: 4900, // 월 요금(부가세 포함), PRO_PRICE_KRW와 같게 유지
};

export const isPlaceholder = (value: string) => value.startsWith("[");

// 전자상거래법 제10조에 따라 화면에 표시하는 사업자 정보. 하나라도
// 자리표시자면 표시하지 않습니다.
export const businessInfo = [
  ["상호", legal.operator],
  ["대표자", legal.representative],
  ["사업자등록번호", legal.businessNumber],
  ["통신판매업 신고번호", legal.mailOrderNumber],
  ["주소", legal.address],
  ["문의", legal.contact],
] as const;

export const businessReady = businessInfo.every(([, v]) => !isPlaceholder(v));

export const won = (n: number) => n.toLocaleString("ko-KR") + "원";
