// Run after updating the catalog. Only curriculum text is encoded, never student records.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(
  new URL("../tmp/model/package.json", import.meta.url),
);
const { pipeline, env } = require("@huggingface/transformers");
env.allowRemoteModels = false;
env.localModelPath = "tmp/model/";
const encoder = await pipeline("feature-extraction", "e5", {
  dtype: "q8",
  device: "cpu",
});
const courses = JSON.parse(fs.readFileSync("lib/schools/yonsei/data/catalog.json", "utf8"));
const fields = [
  "인공지능과 머신러닝",
  "반도체와 소자",
  "로봇과 자동제어",
  "통신과 네트워크",
  "전자회로와 회로설계",
  "임베디드 시스템과 컴퓨터구조",
  "에너지와 전력공학",
  "신호 및 영상처리",
  "바이오 및 의료전자",
];
const batch = [
  ...courses.map((c) => [
    c.code,
    "passage: " + c.name + (c.area ? " " + c.area : ""),
  ]),
  ...fields.map((f) => [f, "query: " + f]),
];
const vectors = {};
for (let i = 0; i < batch.length; i += 12) {
  const part = batch.slice(i, i + 12);
  const embeddings = await encoder(
    part.map((pair) => pair[1]),
    { pooling: "mean", normalize: true },
  );
  embeddings.tolist().forEach((vec, j) => {
    vectors[part[j][0]] = vec.map((v) => Math.round(v * 10000));
  });
}
fs.writeFileSync(
  "lib/schools/yonsei/data/course-embeddings.json",
  JSON.stringify({ model: "Xenova/multilingual-e5-small", fields, vectors }),
);
await encoder.dispose();
for (const f of fields)
  console.log(
    f,
    courses
      .map((c) => [
        c.name,
        vectors[c.code].reduce((a, x, i) => a + x * vectors[f][i], 0),
      ])
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map((c) => c[0]),
  );
