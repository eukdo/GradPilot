import { normalize } from "./cloudData";
import { keyOf } from "./import";
import { uid, type Data, type Plan } from "./types";

// Compare academic content independently of local identifiers and display names.
const planContent = (plan: Plan) =>
  JSON.stringify(plan.semesters, (key, value) =>
    key === "id" ? undefined : value,
  );

export function guestTransfer(account: Data, local: Data, fresh: boolean) {
  const guest = normalize(local);
  const saved = normalize(account);
  if (fresh)
    return {
      data: guest,
      added: guest.courses.length,
      plans: guest.plans.length,
      skipped: 0,
      conflicts: 0,
      fresh,
    };
  const key = (c: Data["courses"][number]) =>
    c.code.trim() ? keyOf(c) : [c.year, c.term, c.name.trim()].join("/");
  const known = new Map(saved.courses.map((c) => [key(c), c]));
  let skipped = 0,
    conflicts = 0;
  for (const c of guest.courses) {
    const previous = known.get(key(c));
    if (previous) {
      skipped++;
      if (
        previous.grade !== c.grade ||
        previous.credits !== c.credits ||
        previous.category !== c.category ||
        previous.name !== c.name ||
        previous.area !== c.area ||
        !!previous.retake !== !!c.retake ||
        previous.countsAsMajor !== c.countsAsMajor ||
        (previous.accepted !== false) !== (c.accepted !== false)
      )
        conflicts++;
      continue;
    }
    const row = { ...c, id: uid() };
    saved.courses.push(row);
    known.set(key(c), row);
  }
  const contents = new Set(saved.plans.map(planContent));
  for (const p of guest.plans) {
    const content = planContent(p);
    if (!p.semesters.length || contents.has(content)) continue;
    contents.add(content);
    const name = saved.plans.some((existing) => existing.name === p.name)
      ? p.name.slice(0, 287) + " (게스트)"
      : p.name;
    saved.plans.push({ ...p, id: uid(), name });
  }
  return {
    data: normalize(saved),
    added: saved.courses.length - account.courses.length,
    plans: saved.plans.length - account.plans.length,
    skipped,
    conflicts,
    fresh,
  };
}
