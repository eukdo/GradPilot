import type { RuleSet } from "../engine";
import type { CommonRequirements, CommonRequirementId } from "./types";

type Rule = RuleSet["requirements"][number];
export type CommonOverride = Partial<
  Pick<Rule, "title" | "required" | "description" | "slots" | "codes" | "any">
>;

/**
 * 학교 설정에 켜진 공통 요건을 졸업 요건 한 줄로 만든다. 설정이 없으면 undefined를
 * 돌려주므로, 그 학교에는 요건이 생기지 않는다.
 */
export function commonRequirement(
  config: CommonRequirements,
  id: CommonRequirementId,
  override: CommonOverride = {},
): Rule | undefined {
  const base = { id, verified: true } as const;
  let rule: Rule | undefined;
  switch (id) {
    case "chapel": {
      const c = config.chapel;
      if (c)
        rule = {
          ...base,
          title: c.title,
          required: c.count,
          description: c.description,
          unit: "회",
          any: c.match,
        };
      break;
    }
    case "religion": {
      const c = config.religion;
      if (c)
        rule = {
          ...base,
          title: c.title,
          required: c.credits,
          description: c.description,
          unit: "학점",
          any: c.match,
        };
      break;
    }
    case "writing": {
      const c = config.writing;
      if (c)
        rule = {
          ...base,
          title: c.title,
          required: c.credits,
          description: c.description,
          unit: "학점",
          codes: c.codes,
        };
      break;
    }
    case "residential": {
      const c = config.residential;
      if (c) {
        const ids = override.slots?.map((s) => s[0]) ?? Object.keys(c.names);
        rule = {
          ...base,
          id: "rc",
          title: c.title,
          required: ids.length,
          description:
            "이수 대상은 " +
            ids.map((x) => c.names[x] ?? x).join(", ") +
            "입니다.",
          unit: "학점",
          slots: ids.map((x) => [x]),
        };
      }
      break;
    }
    case "service": {
      const c = config.service;
      if (c)
        rule = {
          ...base,
          title: c.title,
          required: 1,
          description: c.description,
          unit: "과목",
          codes: c.codes,
        };
      break;
    }
  }
  return rule && { ...rule, ...override };
}
