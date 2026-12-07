import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { previewOf } from "@/lib/linkpreview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 作品缩略图信息：只按作品 id 取数据库里登记的链接去识别（不接受任意网址），返回标题、分享图、能否嵌入预览 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") || "";
  const w = sqlite().prepare("select url from agent_works where id = ? and url <> ''").get(id) as { url: string } | undefined;
  if (!w) return NextResponse.json({ error: "作品不存在" }, { status: 404 });
  const v = await previewOf(w.url);
  return NextResponse.json(v, { headers: { "Cache-Control": "private, max-age=3600" } });
}
