import { keyOf, validCourse, type Entry } from "./import";
import type { Course } from "./types";
import { sameName, catalog } from "./catalog";
export type ImportInfo = { skipped: number; files: number; failures: string[] };
export function consolidate(
  entries: Entry[],
  existing: Course[],
  scale: number,
) {
  const known = new Map(existing.map((c) => [keyOf(c), c]));
  const rows: Entry[] = [];
  for (const row of entries) {
    const c = row.course;
    // Never collapse missing dates, different attempts or conflicting grades.
    if (!validCourse(c, scale)) {
      rows.push(row);
      continue;
    }
    const key = keyOf(c),
      old = known.get(key);
    if (!old) {
      known.set(key, c);
      rows.push(row);
      continue;
    }
    const subject = catalog.find((x) => x.code === c.code);
    const sameTitle =
      old.name.trim() === c.name.trim() ||
      !!(subject && sameName(subject, old.name) && sameName(subject, c.name));
    if (
      sameTitle &&
      old.grade === c.grade &&
      old.credits === c.credits &&
      old.category === c.category &&
      (old.area ?? "") === (c.area ?? "") &&
      old.level === c.level &&
      !!old.retake === !!c.retake &&
      (old.accepted !== false) === (c.accepted !== false)
    )
      continue;
    rows.push(row);
  }
  return { rows, skipped: entries.length - rows.length };
}

export async function readBatch(
  files: File[],
  signal: AbortSignal,
  read: (file: File, progress: (s: string) => void) => Promise<Entry[]>,
  progress: (s: string) => void,
) {
  if (files.length > 12)
    throw new RangeError("한 번에 최대 12개 파일까지 선택해 주세요.");
  if (files.reduce((n, f) => n + f.size, 0) > 100 * 1024 ** 2)
    throw new RangeError(
      "선택한 파일의 합계가 100MB를 넘습니다. 나누어 가져와 주세요.",
    );
  const entries: Entry[] = [],
    failures: string[] = [];
  for (const [i, file] of files.entries()) {
    signal.throwIfAborted();
    const label = "파일 " + (i + 1);
    const report = (s: string) =>
      progress(i + 1 + " / " + files.length + " · " + s);
    report("읽는 중");
    try {
      const rows = await read(file, report);
      if (!rows.length) failures.push(label + " · 과목을 찾지 못했습니다.");
      for (const row of rows) entries.push({ ...row, source: i + 1 });
    } catch (e) {
      signal.throwIfAborted();
      failures.push(
        label +
          " · " +
          (e instanceof RangeError
            ? e.message
            : "파일을 읽지 못했습니다. 암호와 형식을 확인하세요."),
      );
    }
    if (entries.length > 3000)
      throw new RangeError("과목 수가 너무 많습니다. 파일을 나눠 주세요.");
  }
  signal.throwIfAborted();
  return { entries, failures };
}
