import { notices } from "../../../server/yonsei.mjs";
export async function GET() {
  try {
    return Response.json(await notices());
  } catch {
    return Response.json(
      { error: "수강편람 공지를 확인할 수 없습니다." },
      { status: 503 },
    );
  }
}
