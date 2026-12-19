// Server only: reads pasted 강의평 with Claude when ANTHROPIC_API_KEY is set.
// Without a key, or when the call fails, the rules in lib/course-tags.ts
// answer instead, so the feature never depends on the API.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import {
  attendanceKinds,
  examCounts,
  gradingLevels,
  homeworkLevels,
  readReviews,
  teamLevels,
  type CourseTags,
} from "../course-tags";

const answer = z.object({
  honey: z
    .boolean()
    .describe("꿀강: 학점 받기 수월하고 부담이 적다는 평이 우세한가"),
  great: z
    .boolean()
    .describe("명강: 잘 가르치고 배울 것이 많다는 평이 우세한가"),
  video: z.boolean().describe("동영상(녹화) 강의로 진행된다는 언급이 있는가"),
  homework: z.enum(homeworkLevels).nullable(),
  team: z.enum(teamLevels).nullable().describe("조모임·팀플"),
  grading: z.enum(gradingLevels).nullable().describe("학점 비율"),
  attendance: z.enum(attendanceKinds).nullable().describe("출결 방식"),
  exams: z.enum(examCounts).nullable().describe("시험 횟수"),
  rating: z.number().nullable().describe("텍스트에 적힌 평균 평점(0~5)"),
  reviews: z.number().int().describe("붙여 넣은 강의평 개수"),
  summary: z
    .string()
    .describe("수강 결정에 도움이 되는 한두 문장 요약, 120자 이내, 존댓말"),
});

const system = `연세대학교 학생이 직접 복사해 붙여 넣은 강의평을 읽고 한 과목의 특징을 정리합니다.
- 텍스트에 근거가 없는 항목은 null로 둡니다. 추측하지 않습니다.
- 에브리타임 요약 항목(과제, 조모임, 학점 비율, 출결, 시험 횟수)이 있으면 그 값을 우선합니다. 학점 비율 '학점느님'은 너그러움, '비율 채워줌'은 보통, '매우 깐깐함'은 깐깐함입니다.
- 여러 강의평의 의견이 갈리면 다수 의견을 따릅니다.
- 교수 이름이나 작성자를 알아볼 수 있는 내용은 요약에 넣지 않습니다.`;

export const aiAvailable = () => !!process.env.ANTHROPIC_API_KEY;

export async function tagReviews(
  text: string,
  course: { code: string; name: string },
): Promise<CourseTags> {
  const rules = readReviews(text, course);
  if (!aiAvailable()) return rules;
  try {
    const client = new Anthropic({ timeout: 25_000, maxRetries: 1 });
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: betaZodOutputFormat(answer) },
      system,
      messages: [
        {
          role: "user",
          content: `과목: ${course.name} (${course.code})\n\n<reviews>\n${text}\n</reviews>`,
        },
      ],
    });
    const out = response.parsed_output;
    if (response.stop_reason === "refusal" || !out) return rules;
    return {
      ...rules,
      ...out,
      video: out.video || rules.video || undefined,
      rating:
        out.rating !== null && out.rating >= 0 && out.rating <= 5
          ? out.rating
          : rules.rating,
      reviews: Math.max(0, Math.min(10000, out.reviews || rules.reviews)),
      summary: out.summary.slice(0, 300),
      source: "ai",
    };
  } catch (error) {
    console.error("review tags: falling back to rules", error);
    return rules;
  }
}
