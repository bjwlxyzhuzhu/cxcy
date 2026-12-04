import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { digitalHumanBase } from "@/lib/digital-human";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 和教师数字分身对话：登录后可用。只转发最近 10 条对话文字（不带学号、姓名等身份信息），
 * 原样转回对方站点的流式回答（text/event-stream，每段 data: {"t": "..."}）。
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "请先登录，再和老师的数字分身对话" }, { status: 401 });
  const base = digitalHumanBase();
  if (!base) return NextResponse.json({ error: "数字分身还没有配置" }, { status: 404 });
  let body: { messages?: unknown };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m): m is { role: string; content: string } => !!m && typeof m === "object" && ["user", "assistant"].includes((m as { role?: string }).role || "") && typeof (m as { content?: unknown }).content === "string")
    .slice(-10)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") return NextResponse.json({ error: "请输入问题" }, { status: 400 });
  try {
    const r = await fetch(base + "/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }) });
    if (!r.ok || !r.body) {
      const j = await r.json().catch(() => ({} as { error?: string }));
      return NextResponse.json({ error: j.error || "数字分身暂时无法回答，请稍后再试" }, { status: 502 });
    }
    return new Response(r.body, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache" } });
  } catch {
    return NextResponse.json({ error: "连不上数字分身，请稍后再试" }, { status: 502 });
  }
}
