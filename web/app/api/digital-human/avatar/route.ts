import { digitalHumanAvatarPaths, digitalHumanBase } from "@/lib/digital-human";

export const runtime = "nodejs";
// 必须动态：Docker 构建时没有 DIGITAL_HUMAN_URL，若被静态化会把“未配置”永久缓存下来，头像就一直裂图
export const dynamic = "force-dynamic";

const cache = new Map<string, { at: number; type: string; buf: ArrayBuffer }>();

/** 转发数字分身头像（服务器取图，浏览器只访问本平台）；?i=序号 选第几张 */
export async function GET(req: Request) {
  const base = digitalHumanBase();
  if (!base) return new Response("未配置", { status: 404 });
  const paths = digitalHumanAvatarPaths();
  const i = Math.max(0, Math.min(paths.length - 1, Number(new URL(req.url).searchParams.get("i")) || 0));
  const url = base + paths[i];
  const hit = cache.get(url);
  const send = (h: { type: string; buf: ArrayBuffer }) => new Response(h.buf, { headers: { "Content-Type": h.type, "Cache-Control": "public, max-age=3600" } });
  if (hit && Date.now() - hit.at < 3600e3) return send(hit);
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    if (!r.ok) return hit ? send(hit) : new Response("头像暂不可用", { status: 502 });
    const h = { at: Date.now(), type: r.headers.get("content-type") || "image/webp", buf: await r.arrayBuffer() };
    cache.set(url, h);
    return send(h);
  } catch {
    return hit ? send(hit) : new Response("头像暂不可用", { status: 502 });
  }
}
