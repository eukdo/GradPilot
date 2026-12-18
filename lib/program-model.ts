import model from "./schools/yonsei/data/program-vectors.json";
import { termKey, type Data, type Subject } from "./types";

export const programFields = model.fields;
const vectors: Record<string, number[]> = model.features;
function centered(values: number[]) {
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const v = values.map((x) => x - avg);
  const scale = Math.hypot(...v) || 1;
  return v.map((x) => x / scale);
}
const embeddings = new Map(
  Object.entries(vectors).map(([k, v]) => [k, centered(v)]),
);
// Each feature is the multilingual E5 cosine to one of the subject prompts.
// Keep the student's weighted profile in memory only.
export function preferenceFor(
  data: Data,
  pool: Subject[],
  interests: string[],
  useGrades: boolean,
) {
  const weights = programFields.map(() => 0);
  const add = (key: string, weight: number) =>
    embeddings.get(key)?.forEach((v, i) => (weights[i] += v * weight));
  for (const label of interests)
    if (programFields.includes(label)) add(label, 3);
  if (useGrades) {
    const last = new Map<string, string>();
    for (const c of [...data.courses].sort((a, b) => termKey(a) - termKey(b)))
      if (c.accepted !== false && /^[A-DF]/.test(c.grade))
        last.set(c.code, c.grade);
    for (const [k, g] of last)
      add(
        k,
        (g.startsWith("A") ? 1 : g.startsWith("B") ? 0.3 : -0.3) /
          Math.sqrt(last.size),
      );
  }
  if (!weights.some(Boolean))
    for (const c of pool)
      if (c.category.startsWith("전공"))
        add(c.code, c.category === "전공기초" ? 3 : 1);
  const direction = centered(weights);
  return (code: string) =>
    embeddings.get(code)?.reduce((s, x, i) => s + direction[i] * x, 0) ?? 0;
}
