import { describe, expect, it } from "vitest";
import { parseLog, sortLog, type CertEntry } from "@/lib/cert-log";

const e = (date: string, type: string): CertEntry => ({
  id: date + type,
  date,
  type,
  lang: "국문",
  kind: "무료 출력",
  copies: 1,
  to: "",
});

describe("certificate log", () => {
  it("ignores broken storage", () => {
    expect(parseLog("{oops")).toEqual([]);
    expect(parseLog('[{"date":1}]')).toEqual([]);
  });
  it("lists newest first", () => {
    const log = sortLog([e("2026-03-02", "재학증명서"), e("2026-12-19", "성적증명서")]);
    expect(log.map((x) => x.date)).toEqual(["2026-12-19", "2026-03-02"]);
  });
});
