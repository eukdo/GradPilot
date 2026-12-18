#!/usr/bin/env node
// 학교별 졸업 기준 데이터를 한 번에 만들고 검증한다.
//
//   node scripts/school-data.mjs build <학교> <요람 폴더> [--skip 단계,...]
//   node scripts/school-data.mjs check [<학교>]
//
// build는 scripts/schools/<학교>/pipeline.json의 단계를 순서대로 돌린 뒤 check를 실행하고,
// 바뀐 데이터 파일을 보여 준다. check는 PDF 없이 저장소의 JSON만 검증한다
// (tests/school-data.test.ts). 새 학교는 docs/schools.md를 따라 pipeline.json을 만든다.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const [command, school, input, ...rest] = process.argv.slice(2);
const skipAt = rest.indexOf("--skip");
const skip = new Set(skipAt >= 0 ? (rest[skipAt + 1] ?? "").split(",") : []);
const schools = readdirSync("scripts/schools").filter((d) =>
  existsSync(join("scripts/schools", d, "pipeline.json")),
);

function run(cmd, args) {
  console.log("$ " + [cmd, ...args].join(" "));
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: false });
  if (r.status !== 0) {
    console.error(`실패: ${cmd} (종료 코드 ${r.status})`);
    process.exit(r.status ?? 1);
  }
}
function check(id) {
  run("npx", [
    "vitest",
    "run",
    "tests/school-data.test.ts",
    ...(id ? ["-t", id] : []),
  ]);
}
function usage(message) {
  if (message) console.error(message);
  console.error(
    "사용법: node scripts/school-data.mjs build <학교> <요람 폴더> [--skip 단계]\n" +
      "        node scripts/school-data.mjs check [<학교>]\n" +
      "학교: " +
      schools.join(", "),
  );
  process.exit(1);
}

if (command === "check") {
  if (school && !schools.includes(school))
    usage("등록되지 않은 학교: " + school);
  check(school);
} else if (command === "build") {
  if (!school || !schools.includes(school)) usage("학교를 지정하세요.");
  if (!input || !existsSync(input)) usage("요람 폴더가 없습니다: " + input);
  const manifest = JSON.parse(
    readFileSync(join("scripts/schools", school, "pipeline.json"), "utf8"),
  );
  for (const [i, step] of manifest.steps.entries()) {
    const id = step.output.replace(/\.json$/, "");
    const label = `[${i + 1}/${manifest.steps.length}] ${step.name}`;
    if (skip.has(id)) {
      console.log(label + " · 건너뜀");
      continue;
    }
    console.log(label);
    const [cmd, ...args] = step.run.map((a) => a.replace("{input}", input));
    run(cmd, args);
  }
  check(school);
  console.log("\n바뀐 데이터 파일:");
  run("git", ["diff", "--stat", "--", manifest.data]);
} else usage();
