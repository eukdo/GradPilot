// 운영자 정보. 값이 정해지면 여기만 바꾸면 개인정보처리방침, 이용약관,
// 하단 운영자 정보 표시에 모두 반영됩니다. 대괄호로 시작하는 값은 아직
// 정하지 않은 자리표시자입니다. 서비스는 무료·비영리로 운영하므로 사업자
// 등록번호와 통신판매업 신고번호는 표시하지 않습니다.
export const legal = {
  service: "막학기",
  operator: "[운영자 이름]",
  contact: "[문의 이메일]",
  effective: "2026년 12월 [일]",
};

export const isPlaceholder = (value: string) => value.startsWith("[");

// 화면 하단에 표시하는 운영자 정보. 하나라도 자리표시자면 표시하지 않습니다.
export const operatorInfo = [
  ["운영자", legal.operator],
  ["문의", legal.contact],
] as const;

export const operatorReady = operatorInfo.every(([, v]) => !isPlaceholder(v));
