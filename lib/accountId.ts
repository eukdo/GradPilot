// These addresses are private Auth identifiers, not contact email addresses.
export const idDomain = "@accounts.gradpilot.invalid";
export function loginAddress(value: string) {
  const name = value.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{3,23}$/.test(name))
    throw new Error(
      "아이디는 영문으로 시작하는 영문, 숫자, 밑줄 4~24자로 입력하세요.",
    );
  return name + idDomain;
}
export function checkPassword(value: string) {
  if (value.trim().length < 12 || new TextEncoder().encode(value).length > 72)
    throw new Error(
      "비밀번호는 앞뒤 공백을 빼고 12자 이상, 전체 72바이트 이하로 입력하세요.",
    );
}
