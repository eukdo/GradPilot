import type { Profile } from "../types";
import type { School } from "./types";
import { yonsei } from "./yonsei";

export type { School, ProgramBase, CommonRequirements } from "./types";

/**
 * 지원하는 학교 목록(학교 → 입학년도 → 학과). 새 학교는 lib/schools/<id>/에 만들고
 * 여기에 추가한다. 첫 항목이 새 사용자의 기본 학교다.
 */
export const schools: School[] = [yonsei];
export const defaultSchool = schools[0];

export function schoolNamed(name: string | undefined): School | undefined {
  const key = name?.trim();
  if (!key) return;
  return schools.find(
    (s) => s.name === key || s.id === key || s.aliases?.includes(key),
  );
}
/** 학적의 학교. 등록되지 않은 이름이면 undefined(졸업 기준 미등록으로 다룬다). */
export const schoolOf = (profile: Pick<Profile, "school">) =>
  schoolNamed(profile.school);
/** 화면 문구용: 등록되지 않은 학교면 기본 학교 대신 저장된 이름을 그대로 쓴다. */
export const schoolLabel = (profile: Pick<Profile, "school">) =>
  schoolOf(profile)?.shortName ?? profile.school.split(" ")[0];

export const programFor = (profile: Profile) =>
  schoolOf(profile)?.programFor(profile);
export const rulesFor = (profile: Profile) => schoolOf(profile)?.rules(profile);
