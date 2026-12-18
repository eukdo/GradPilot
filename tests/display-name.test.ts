import { describe, it, expect } from "vitest";
import { emptyData } from "./transcript";
import { normalize } from "../lib/cloudData";
import { displayName, displayParts, initialProfile } from "../lib/types";

describe("display name", () => {
  const profile = {
    ...initialProfile,
    department: "전기전자공학부",
    year: 2022,
  };
  it("prefers the nickname, then department and admission year", () => {
    expect(displayName({ ...profile, nickname: " 문홍 " }, "게스트")).toBe(
      "문홍",
    );
    expect(displayName({ ...profile, nickname: "  " }, "게스트")).toBe(
      "전기전자공학부 22학번",
    );
    expect(displayParts(profile, "게스트")).toEqual([
      "전기전자공학부",
      "22학번",
    ]);
    expect(displayName(initialProfile, "내 계정")).toBe("내 계정");
  });
  it("keeps the nickname through cloud and backup normalization", () => {
    const data = { ...emptyData, profile: { ...profile, nickname: "문홍" } };
    expect(normalize(data).profile.nickname).toBe("문홍");
    expect(() =>
      normalize({
        ...data,
        profile: { ...profile, nickname: "가".repeat(21) },
      }),
    ).toThrow();
  });
});
