// 학교별 졸업 기준 데이터 검증. `node scripts/school-data.mjs check`가 이 파일을 돌린다.
// 요람을 다시 파싱한 뒤 학과·학번이 빠지거나 숫자가 어긋나면 여기서 실패한다.
import { describe, expect, test } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { schools } from "@/lib/schools";
import type { Profile } from "@/lib/types";

const code = /^[A-Z]{2,5}\d{4}$/;

for (const school of schools) {
  describe(school.id, () => {
    test(`${school.id} 데이터 파이프라인 출력이 있고 JSON으로 읽힌다`, () => {
      const path = `scripts/schools/${school.id}/pipeline.json`;
      expect(existsSync(path)).toBe(true);
      const manifest = JSON.parse(readFileSync(path, "utf8"));
      expect(manifest.school).toBe(school.id);
      for (const step of manifest.steps) {
        const file = `${manifest.data}/${step.output}`;
        expect(existsSync(file), file).toBe(true);
        expect(
          () => JSON.parse(readFileSync(file, "utf8")),
          file,
        ).not.toThrow();
      }
    });

    test(`${school.id} 학번·학과 기준이 겹치지 않고 학점이 맞다`, () => {
      expect(school.programs.length).toBeGreaterThan(0);
      const seen = new Set<string>();
      for (const p of school.programs) {
        const key = p.year + " " + p.department;
        expect(seen.has(key), "중복 " + key).toBe(false);
        seen.add(key);
        expect(p.department.trim(), key).toBe(p.department);
        expect(p.college, key).toBeTruthy();
        expect(p.total, key).toBeGreaterThan(0);
        expect(p.major, key).toBeGreaterThanOrEqual(0);
        expect(p.major, key).toBeLessThanOrEqual(p.total);
        if (p.double) expect(p.double, key).toBeLessThanOrEqual(p.total);
      }
    });

    test(`${school.id} 모든 학번·학과의 졸업 규칙을 만들 수 있다`, () => {
      const problems: string[] = [];
      for (const p of school.programs) {
        const profile: Profile = {
          school: school.name,
          department: p.department,
          year: p.year,
          track: school.tracks[0],
          scale: 4.3,
        };
        const key = p.year + " " + p.department;
        const found = school.programFor(profile);
        if (found !== p) {
          problems.push(key + ": programFor가 다른 기준을 찾음");
          continue;
        }
        const rules = school.rules(profile);
        if (!rules) {
          problems.push(key + ": 규칙 없음");
          continue;
        }
        if (rules.profile.school !== school.name)
          problems.push(key + ": 규칙의 학교 이름이 다름");
        const total = rules.requirements.find((r) => r.id === "total");
        if (total?.required !== p.total)
          problems.push(key + `: 총학점 ${total?.required} ≠ ${p.total}`);
        const ids = rules.requirements.map((r) => r.id);
        if (new Set(ids).size !== ids.length)
          problems.push(key + ": 요건 id 중복 " + ids.join(","));
        for (const r of rules.requirements) {
          if (!(r.required >= 0)) problems.push(`${key} ${r.id}: 기준값 없음`);
          for (const slot of r.slots ?? []) {
            if (!slot.length) problems.push(`${key} ${r.id}: 빈 칸`);
            for (const c of slot)
              if (!code.test(c)) problems.push(`${key} ${r.id}: 학정번호 ${c}`);
          }
        }
      }
      expect(problems).toEqual([]);
    });
  });
}
