import { catalog, reference } from "./catalog";
import { evaluate } from "./engine";
import { activePlan, planned } from "./academic";
import { type Data } from "./types";
export function suggestions(d: Data, pool = catalog) {
  const existing = planned(activePlan(d));
  const results = evaluate(d.profile, d.courses, existing);
  const wanted = results.filter((r) => r.verified && r.status === "미충족");
  const seen = new Set(
    [...d.courses, ...existing]
      .filter(
        (c) =>
          c.accepted !== false &&
          !["NP", "F", "W"].includes(c.grade) &&
          c.code !== "UCA1101",
      )
      .map((c) => c.code),
  );
  return pool
    .map((c) => {
      const known = seen.has(c.code);
      const after =
        known ||
        (pool === catalog && reference(c.code)?.review) ||
        !wanted.length
          ? []
          : evaluate(d.profile, d.courses, [
              ...existing,
              {
                ...c,
                id: "candidate",
                year: 2200,
                term: "겨울학기",
                grade: "이수 중",
              },
            ]);
      const helps = wanted.filter((r) =>
        after.some((a) => a.id === r.id && a.current > r.current),
      );
      const specific = helps.filter((r) => r.id !== "total");
      const direct = specific.some((r) => r.missing.includes(c.code));
      return {
        c,
        reason: specific.map((r) => r.title).join(" · "),
        seen: known,
        rank: known ? 0 : (direct ? 10 : 1) + specific.length,
      };
    })
    .sort((a, b) => b.rank - a.rank);
}
