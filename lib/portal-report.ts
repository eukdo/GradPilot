import type { Subject } from "./types";
import { normalCode, parseTable, readPeriod, type Entry } from "./import";
export type PdfCell = { x: number; y: number; text: string };
export function portalReport(
  cells: PdfCell[],
  width: number,
  catalog: Subject[],
  state: { period?: string; layout?: boolean },
): Entry[] | undefined {
  const parts = cells
    .map((c) => ({ ...c, x: c.x / width, text: c.text.normalize("NFKC") }))
    .sort((a, b) => (Math.abs(a.y - b.y) > 1 ? b.y - a.y : a.x - b.x));
  // PDFs can split the prefix, digits and grade suffix into separate glyph runs.
  const codes: PdfCell[] = [];
  for (const p of parts) {
    if (
      p.x <= 0.397 ||
      p.x >= 0.47 ||
      !p.text.trim() ||
      codes.some((c) => Math.abs(c.y - p.y) < 2)
    )
      continue;
    const single = normalCode(p.text);
    const text = /^[A-Z]{2,5}\d{4}$/.test(single)
      ? single
      : normalCode(
          parts
            .filter((c) => Math.abs(c.y - p.y) < 2 && c.x > 0.397 && c.x < 0.47)
            .sort((a, b) => a.x - b.x)
            .map((c) => c.text)
            .join("")
            .replace(/\s/g, ""),
        );
    if (/^[A-Z]{2,5}\d{4}$/.test(text)) codes.push({ ...p, text });
  }
  if (!codes.length) return;
  const headings = parts.filter(
    (p) => p.x < 0.17 && /20\d\d학년도/.test(p.text),
  );
  const headers = parts
    .map((c) => c.text)
    .join("")
    .replace(/\s/g, "");
  if (
    !state.layout &&
    !(
      headers.includes("학정번호") &&
      headers.includes("분반") &&
      headers.includes("평가")
    ) &&
    !(headings.length && codes.length >= 2)
  )
    return;
  if (
    !codes.some((c) =>
      parts.some(
        (p) =>
          Math.abs(p.y - c.y) < 3 &&
          p.x > 0.756 &&
          p.x < 0.79 &&
          /^(?:[A-D][0O+-]?|P|NP|W|F)$/.test(p.text.trim()),
      ),
    )
  )
    return;
  state.layout = true;
  const result: Entry[] = [];
  for (const row of codes) {
    const near = parts.filter((p) => Math.abs(row.y - p.y) < 6.5);
    const col = (from: number, to: number) =>
      near
        .filter((p) => p.x >= from && p.x < to)
        .map((p) => p.text.trim())
        .join("");
    const section = col(0, 0.17);
    const heading = readPeriod(section);
    if (heading) state.period = heading[0];
    else if (section.includes("학년도")) state.period = undefined;
    const mark = col(0.83, 0.874);
    const item = parseTable(
      [
        ["학기", "구분", "학정번호", "과목명", "학점", "성적", "재수강"],
        [
          state.period ?? "",
          col(0.365, 0.396),
          row.text,
          col(0.515, 0.66),
          col(0.718, 0.756),
          col(0.756, 0.79),
          mark === "R" ? "예" : "",
        ],
      ],
      catalog,
    )[0];
    if (item) {
      if (mark === "S" || mark === "R") item.notes.push("재수강 " + mark);
      result.push(item);
    }
  }
  return result;
}
