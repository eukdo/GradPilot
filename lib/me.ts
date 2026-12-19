// 막학기 is one person's app. Their school record is fixed here, so there is
// no school, department or 학번 picker and no other program's rules show up.
import type { Data, Profile } from "@/lib/types";

export const ME = {
  school: "연세대학교 신촌캠퍼스",
  department: "전기전자공학부",
  year: 2022,
  track: "단일전공",
} as const satisfies Partial<Profile>;

export const meLabel = `${ME.department} · ${String(ME.year).slice(-2)}학번 · ${ME.track}`;

/** The saved profile with the fixed school record; nickname and scale stay. */
export function mine(p: Profile): Profile {
  return {
    ...p,
    ...ME,
    transfer: undefined,
    scale: p.scale ?? 4.3,
  };
}

const fixed = new WeakMap<Data, Data>();
/** Same object back for the same input, so React state stays stable. */
export function myData(d: Data): Data {
  const p = d.profile;
  if (
    p.school === ME.school &&
    p.department === ME.department &&
    p.year === ME.year &&
    p.track === ME.track &&
    !p.transfer
  )
    return d;
  let out = fixed.get(d);
  if (!out) fixed.set(d, (out = { ...d, profile: mine(p) }));
  return out;
}
