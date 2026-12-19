import { describe, expect, it } from "vitest";
import { findServices } from "@/lib/yonsei-services";

describe("findServices", () => {
  it("routes plain requests to the right portal service", () => {
    expect(findServices("학생증 재발급")[0].label).toBe("학생증발급");
    expect(findServices("성적증명서 떼고 싶어")[0].label).toBe("인터넷증명서");
    expect(findServices("송도 셔틀 예약")[0].label).toBe("국제캠퍼스 셔틀버스");
    expect(findServices("도서 대출 연장")[0].label).toBe("학술문화처 도서관");
  });
  it("returns nothing for unrelated words", () => {
    expect(findServices("피자 주문")).toEqual([]);
  });
});
