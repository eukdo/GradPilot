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

// Derive a common topic space from the public titles, with no student inputs.
const data = JSON.parse(fs.readFileSync("lib/schools/yonsei/data/history.json", "utf8"));
const courses = Object.assign({}, ...Object.values(data).map((d) => d.records));
Object.assign(
  courses,
  JSON.parse(fs.readFileSync("lib/schools/yonsei/data/program-index.json", "utf8"))[2026].extra,
);
const fields = [
  ...JSON.parse(fs.readFileSync("lib/schools/yonsei/data/course-embeddings.json", "utf8")).fields,
  "문학과 창작",
  "외국어와 언어학",
  "한국사와 세계사",
  "철학과 윤리",
  "교육과 심리",
  "사회학과 복지",
  "정치와 국제관계",
  "법과 행정",
  "경제와 금융",
  "경영과 마케팅",
  "회계와 재무",
  "수학과 통계",
  "데이터 과학",
  "프로그래밍과 소프트웨어",
  "물리와 천문",
  "화학과 신소재",
  "생명과 유전",
  "환경과 지구과학",
  "건축과 도시",
  "기계와 설계",
  "산업과 생산관리",
  "의학과 보건",
  "간호와 약학",
  "음악과 공연",
  "미술과 디자인",
  "미디어와 문화",
  "스포츠와 건강",
  "종교와 신학",
  "식품과 영양",
  "의류와 패션",
];
const entries = Object.entries(courses);
const batch = [
  ...fields.map((f) => "query: " + f),
  ...entries.map(([, c]) => "passage: " + c[0]),
];
const rows = [];
for (let i = 0; i < batch.length; i += 32) {
  const v = await encoder(batch.slice(i, i + 32), {
    pooling: "mean",
    normalize: true,
  });
  rows.push(...v.tolist());
  if (i % 640 === 0) console.log(i, batch.length);
}
const mean = rows[0].map(
  (_, i) => rows.reduce((a, r) => a + r[i], 0) / rows.length,
);
const centered = rows.map((row) => {
  const v = row.map((x, i) => x - mean[i]);
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
});
const directions = centered.slice(0, fields.length);
const features = Object.fromEntries(
  [...fields, ...entries.map(([k]) => k)].map((k, i) => [
    k,
    directions.map((dir) =>
      Math.round(100 * dir.reduce((a, x, j) => a + x * centered[i][j], 0)),
    ),
  ]),
);
fs.writeFileSync(
  "lib/schools/yonsei/data/program-vectors.json",
  JSON.stringify({ model: "Xenova/multilingual-e5-small", fields, features }),
);
await encoder.dispose();
