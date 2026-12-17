import { createRequire } from "node:module";
import { cpSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
const require = createRequire(import.meta.url);
const target = "public/readers";
mkdirSync(target, { recursive: true });
const copy = (root, file, to = file) =>
  cpSync(join(root, file), join(target, to), { recursive: true });
const pdf = dirname(require.resolve("pdfjs-dist/package.json"));
for (const file of [
  "cmaps",
  "standard_fonts",
  "wasm",
  "build/pdf.worker.min.mjs",
  "LICENSE",
])
  copy(pdf, file);
const tess = require.resolve("tesseract.js/package.json");
const core = dirname(
  createRequire(tess).resolve("tesseract.js-core/package.json"),
);
for (const file of readdirSync(core).filter((f) => f.endsWith("-lstm.wasm.js")))
  copy(core, file);
copy(core, "LICENSE", "LICENSE-core");
for (const file of ["worker.min.js", "worker.min.js.LICENSE.txt"])
  copy(join(dirname(tess), "dist"), file);
for (const lang of ["kor", "eng"]) {
  const dir = dirname(
    require.resolve("@tesseract.js-data/" + lang + "/package.json"),
  );
  copy(
    dir,
    "4.0.0_best_int/" + lang + ".traineddata.gz",
    lang + ".traineddata.gz",
  );
}
const fontDir = "node_modules/pretendard";
for (const weight of ["Regular", "Bold"])
  copy(
    fontDir,
    "dist/public/static/alternative/Pretendard-" + weight + ".ttf",
    weight + ".ttf",
  );
copy(fontDir, "dist/LICENSE.txt", "OFL.txt");
