import {
  parseTable,
  readPeriod,
  parseDelimited,
  parseTranscript,
  type Entry,
} from "./import";
import type { Subject } from "./types";
import { portalReport } from "./portal-report";
import type { Worker } from "tesseract.js";

type PdfRow = { y: number; parts: { x: number; text: string }[] };
// Split only when both sides have a semester heading on one line and course identifiers.
export function pdfText(rows: PdfRow[], mid: number) {
  const sorted = rows
    .slice()
    .sort((a, b) => b.y - a.y)
    .map((r) => r.parts.slice().sort((a, b) => a.x - b.x));
  const text = (parts: PdfRow["parts"]) => parts.map((p) => p.text).join(" ");
  const left = sorted.map((ps) => text(ps.filter((p) => p.x < mid)));
  const right = sorted.map((ps) => text(ps.filter((p) => p.x >= mid)));
  const code = /\b[A-Z]{2,5}[\s-]?\d{4}\b/i;
  const pair = left.some(
    (l, i) =>
      readPeriod(l) &&
      readPeriod(right[i]) &&
      !code.test(l) &&
      !code.test(right[i]),
  );
  if (pair && left.some((l) => code.test(l)) && right.some((r) => code.test(r)))
    return [...left, ...right].join("\n");
  return sorted.map(text).join("\n");
}

export async function readFile(
  file: File,
  catalog: Subject[],
  progress: (s: string) => void,
  signal: AbortSignal,
): Promise<Entry[]> {
  const ext = file.name.split(".").at(-1)?.toLowerCase();
  if (file.size > 20 * 1024 ** 2)
    throw new RangeError("20MB 이하 파일을 선택해 주세요.");
  if (ext === "csv" || ext === "tsv") {
    const bytes = await file.arrayBuffer();
    let text = new TextDecoder().decode(bytes);
    if (text.includes("�")) text = new TextDecoder("euc-kr").decode(bytes);
    return parseDelimited(text, catalog);
  }
  if (ext === "xlsx") {
    const { Workbook } = await import("exceljs");
    const book = new Workbook();
    await book.xlsx.load(await file.arrayBuffer());
    const out: Entry[] = [];
    for (const sheet of book.worksheets) {
      if (sheet.state !== "visible") continue;
      const rows: string[][] = [];
      sheet.eachRow((row) => {
        if (rows.length >= 2000)
          throw new RangeError("시트당 최대 2,000행까지 읽을 수 있습니다.");
        const values: string[] = [];
        row.eachCell((cell, i) => {
          if (i <= 64) values[i - 1] = cell.text;
        });
        rows.push(values);
      });
      out.push(...parseTable(rows, catalog, sheet.name));
    }
    return out;
  }
  const base = location.origin + "/readers/";
  let worker: Worker | undefined;
  const stop = () => {
    void worker?.terminate();
    worker = undefined;
  };
  signal.addEventListener("abort", stop, { once: true });
  async function ocr(input: File | HTMLCanvasElement, label: string) {
    signal.throwIfAborted();
    progress(label + " · 문자 인식 준비 중");
    if (!worker) {
      const { createWorker, OEM, PSM } = await import("tesseract.js");
      worker = await createWorker("kor+eng", OEM.LSTM_ONLY, {
        workerPath: base + "worker.min.js",
        workerBlobURL: false,
        langPath: base,
        corePath: base,
        cacheMethod: "none",
        errorHandler: () => {},
        logger: (m) => {
          if (m.status === "recognizing text")
            progress("문자 인식 " + Math.round(100 * m.progress) + "%");
        },
      });
      signal.throwIfAborted();
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
        preserve_interword_spaces: "1",
      });
    }
    return (await worker.recognize(input)).data.text;
  }
  try {
    if (ext === "pdf") {
      const pdf = await import("pdfjs-dist");
      pdf.GlobalWorkerOptions.workerSrc = base + "build/pdf.worker.min.mjs";
      const task = pdf.getDocument({
        data: await file.arrayBuffer(),
        cMapUrl: base + "cmaps/",
        standardFontDataUrl: base + "standard_fonts/",
        wasmUrl: base + "wasm/",
        maxImageSize: 24000000,
      });
      const pages: string[] = [];
      const portal: Entry[] = [];
      const layout: { period?: string; layout?: boolean } = {};
      let scanned = false;
      try {
        const doc = await task.promise;
        if (doc.numPages > 20)
          throw new RangeError("20쪽 이하 성적표를 선택해 주세요.");
        for (let i = 1; i <= doc.numPages; i++) {
          signal.throwIfAborted();
          const page = await doc.getPage(i);
          const label = "PDF " + i + " / " + doc.numPages + "쪽";
          progress(label);
          const content = await page.getTextContent();
          const rows: { y: number; parts: { x: number; text: string }[] }[] =
            [];
          for (const item of content.items) {
            if (!("str" in item) || !item.str.trim()) continue;
            const [, , , , x, y] = item.transform;
            let row = rows.find((r) => Math.abs(r.y - y) < 2.8);
            if (!row) {
              row = { y, parts: [] };
              rows.push(row);
            }
            row.parts.push({ x, text: item.str });
          }
          const special = portalReport(
            rows.flatMap((r) => r.parts.map((p) => ({ ...p, y: r.y }))),
            page.view[2] - page.view[0],
            catalog,
            layout,
          );
          if (special?.length) {
            portal.push(...special);
            page.cleanup();
            continue;
          }
          let text = pdfText(rows, (page.view[0] + page.view[2]) / 2);
          if (!parseTranscript(text, catalog).length || text.includes("�")) {
            const dim = page.getViewport({ scale: 1 });
            const viewport = page.getViewport({
              scale: Math.min(3, 2800 / Math.max(dim.width, dim.height)),
            });
            const canvas = document.createElement("canvas");
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            await page.render({ canvas, viewport }).promise;
            const read = await ocr(canvas, label);
            if (parseTranscript(read, catalog, true).length || !text.trim())
              text = read;
            scanned = true;
          }
          pages.push(text);
          page.cleanup();
        }
        return [
          ...portal,
          ...parseTranscript(pages.join("\n"), catalog, scanned),
        ];
      } finally {
        await task.destroy();
      }
    }
    if (ext && ["png", "jpg", "jpeg", "webp"].includes(ext))
      return parseTranscript(await ocr(file, "이미지"), catalog, true);
    throw new RangeError(
      "CSV, XLSX, PDF, JPG, PNG, WebP 파일을 선택해 주세요.",
    );
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
