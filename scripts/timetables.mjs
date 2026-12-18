import { readFile, writeFile } from "node:fs/promises";
import ExcelJS from "exceljs";
import { sectionRow, workbookRows } from "../lib/section-rows.mjs";
const data = new Map();
for (const [id, semester] of [
  [12435, 1],
  [12436, 1],
  [15036, 2],
  [15037, 2],
]) {
  const term = "2026-" + semester + "학기";
  const rows = await workbookRows(
    ExcelJS.Workbook,
    await readFile("tmp/ys-" + id + ".xlsx"),
    term,
  );
  if (!rows.length || rows.some((x) => x[0] !== term))
    throw Error("Unexpected term " + id);
  console.log(id, rows.length);
  for (const r of rows) data.set(r[0] + r[1], r);
}
const portal = JSON.parse(await readFile("tmp/ys-public-rows.json", "utf8"));
let skipped = 0;
for (const [term, campus, , , , id, credits, , closed, time] of portal) {
  const row = sectionRow(term, id, credits, campus, time, closed);
  if (row) data.set(term + id, row);
  else {
    data.delete(term + id);
    skipped++;
  }
}
const sorted = [...data.values()].sort((a, b) =>
  (a[0] + a[1]).localeCompare(b[0] + b[1]),
);
console.log({ skipped, sections: sorted.length });
await writeFile("lib/schools/yonsei/data/sections.json", JSON.stringify(sorted));
