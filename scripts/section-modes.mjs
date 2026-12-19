// Builds lib/schools/yonsei/data/section-modes.json: the 강의유형 (대면,
// 대면+동영상, 실시간, 동영상) of each 학부대학 교양 section, read from the
// "개설 교양교과목 강의유형 및 강의시간" notice workbooks.
//
//   node scripts/section-modes.mjs 2026-1학기=tmp/ys-12435.xlsx 2026-1학기=tmp/ys-12436.xlsx ...
//
// Only the section ID and the type code are kept. Instructor, room and
// capacity columns are never read.
import ExcelJS from "exceljs";
import { writeFileSync } from "node:fs";

const out = {};
const clean = (x) => String(x ?? "").replace(/\s+/g, "");
const pad = (s) => clean(s).padStart(2, "0");
for (const arg of process.argv.slice(2)) {
  const [term, file] = arg.split("=");
  if (!/^20\d{2}-[12]학기$/.test(term) || !file)
    throw Error("usage: <term>=<file.xlsx>");
  const book = new ExcelJS.Workbook();
  await book.xlsx.readFile(file);
  const modes = (out[term] ??= {});
  for (const sheet of book.worksheets) {
    if (sheet.state !== "visible") continue;
    let cols;
    sheet.eachRow((row) => {
      const r = [];
      row.eachCell((cell, i) => (r[i] = clean(cell.text)));
      const type = r.findIndex((x) => x === "강의유형");
      if (type > 0 && r.includes("학정번호")) {
        cols = {
          code: r.indexOf("학정번호"),
          sub: r.findIndex((x) => x === "분반"),
          lab: r.findIndex((x) => /^실습(분반)?$/.test(x ?? "")),
          type,
        };
        return;
      }
      if (!cols) return;
      const code = (r[cols.code] ?? "").toUpperCase();
      const mode = (r[cols.type] ?? "").match(/^([ABC]\d)\./)?.[1];
      if (!/^[A-Z]{2,5}\d{4}$/.test(code) || !r[cols.sub] || !mode) return;
      modes[code + "-" + pad(r[cols.sub]) + "-" + pad(r[cols.lab] || "0")] =
        mode;
    });
  }
}
for (const term of Object.keys(out))
  out[term] = Object.fromEntries(Object.entries(out[term]).sort());
writeFileSync(
  "lib/schools/yonsei/data/section-modes.json",
  JSON.stringify(out, null, 0).replace(/,"(?=[A-Z])/g, ',\n"') + "\n",
);
console.log(
  Object.entries(out).map(([t, m]) => t + " " + Object.keys(m).length),
);
