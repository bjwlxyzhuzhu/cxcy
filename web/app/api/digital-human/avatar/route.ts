import { digitalHumanAvatarPath, digitalHumanBase } from "@/lib/digital-human";

export const runtime = "nodejs";
export const revalidate = 3600;

/** 转发数字分身头像（服务器取图，浏览器只访问本平台） */
export async function GET() {
  const base = digitalHumanBase();
  if (!base) return new Response("未配置", { status: 404 });
  try {
    const r = await fetch(base + digitalHumanAvatarPath(), { next: { revalidate: 3600 } });
    if (!r.ok) return new Response("头像暂不可用", { status: 502 });
    return new Response(await r.arrayBuffer(), { headers: { "Content-Type": r.headers.get("content-type") || "image/webp", "Cache-Control": "public, max-age=3600" } });
  } catch {
    return new Response("头像暂不可用", { status: 502 });
  }
}
