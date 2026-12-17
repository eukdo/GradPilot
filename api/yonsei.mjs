import { notices } from "../server/yonsei.mjs";
export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).end();
  try {
    const data = await notices();
    res.setHeader(
      "Cache-Control",
      "public, s-maxage=3600, stale-while-revalidate=7200",
    );
    return res.status(200).json(data);
  } catch {
    return res
      .status(503)
      .json({ error: "수강편람 공지를 확인할 수 없습니다." });
  }
}
