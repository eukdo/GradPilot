import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import type { Data, Result } from "../types";
import { activePlan, estimate } from "../academic";
import { earned, gpa } from "../engine";
// Server only: the PDF is built in app/api/pro and sent back as bytes.
// scripts/prepare-import.mjs copies these as plain files at build time.
// Do not read them from node_modules: pnpm links it, and Vercel rejects
// functions that carry symlinked directories.
const fontFiles = {
  Regular: () => readFile(join(process.cwd(), "public/readers/Regular.ttf")),
  Bold: () => readFile(join(process.cwd(), "public/readers/Bold.ttf")),
};
const fonts = new Map<string, Promise<Uint8Array>>();
function font(weight: keyof typeof fontFiles) {
  let file = fonts.get(weight);
  if (!file) {
    file = fontFiles[weight]();
    fonts.set(weight, file);
  }
  return file;
}

export async function buildReport(
  data: Data,
  rows: Result[],
  project: boolean,
) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle("막학기 학업 분석");
  const [normal, bold] = await Promise.all(
    (["Regular", "Bold"] as const).map(async (w) =>
      doc.embedFont(await font(w), { subset: false }),
    ),
  );
  const ink = rgb(0.09, 0.12, 0.18),
    muted = rgb(0.32, 0.38, 0.47),
    accent = rgb(0.18, 0.36, 0.87),
    line = rgb(0.89, 0.91, 0.94);
  const { profile: p } = data,
    plan = activePlan(data);
  const goal = rows.find((r) => r.id === "total");
  const date = new Date().toLocaleDateString("ko-KR", {
    timeZone: "Asia/Seoul",
  });
  for (let index = 0; index < rows.length; index += 12) {
    const page = doc.addPage([595, 842]);
    function text(
      str: string,
      x: number,
      y: number,
      size = 10,
      heavy = false,
      color = ink,
      width = 520 - x + 38,
    ) {
      const font = heavy ? bold : normal;
      let s = str.replace(/[\r\n\t]/g, " ").slice(0, 180);
      if (font.widthOfTextAtSize(s, size) > width) {
        while (s && font.widthOfTextAtSize(s + "…", size) > width)
          s = s.slice(0, -1);
        s += "…";
      }
      page.drawText(s, { x, y: 842 - y, size, font, color });
    }
    text("막학기", 38, 46, 15, true, accent);
    text(date, 420, 46, 10, false, muted);
    text("졸업요건 분석 리포트", 38, 87, 23, true);
    text(
      [p.school, p.department, p.year + "학번", p.track].join("   ·   "),
      38,
      110,
      11,
      false,
      muted,
    );
    page.drawRectangle({
      x: 38,
      y: 646,
      width: 519,
      height: 65,
      color: rgb(0.95, 0.97, 1),
    });
    const hasGpa = data.courses.some(
      (c) => c.accepted !== false && /^[A-DF]/.test(c.grade),
    );
    [
      [
        "현재 취득 학점",
        earned(data.courses) + " / " + (goal?.required || "–"),
      ],
      [
        "현재 전체 평점",
        hasGpa ? gpa(data.courses, p.scale).toFixed(2) + " / " + p.scale : "–",
      ],
      ["계획상 학점 도달", estimate(data)],
    ].forEach(([title, value], i) => {
      text(title, 55 + i * 172, 154, 10, false, muted);
      text(value, 55 + i * 172, 179, 15, true, accent);
    });
    text(
      project
        ? "계획 반영   /   " + plan.name + " 및 이수 중 포함"
        : "현재 이수 기준",
      38,
      224,
      12,
      true,
    );
    rows.slice(index, index + 12).forEach((r, i) => {
      const y = 251 + i * 41;
      page.drawLine({
        start: { x: 38, y: 842 - y + 15 },
        end: { x: 557, y: 842 - y + 15 },
        color: line,
        thickness: 0.6,
      });
      text(r.title, 38, y, 11, true, ink, 245);
      text(
        r.required && r.verified
          ? r.current + " / " + r.required + r.unit
          : "–",
        320,
        y,
      );
      text(r.status, 474, y, 10, true, r.status === "충족" ? accent : muted);
      text(r.description, 38, y + 15, 9, false, muted);
    });
    text(
      "참고용 분석입니다. 개별 인정 여부 및 최종 졸업 심사는 학교에서 확인하세요.",
      38,
      762,
      10,
      true,
    );
    text(rows[index].source, 38, 782, 9, false, muted);
    text(
      index / 12 + 1 + " / " + Math.ceil(rows.length / 12),
      519,
      811,
      10,
      false,
      muted,
    );
  }
  return doc.save();
}
