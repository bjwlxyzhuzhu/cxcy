import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { engine, pickClass, saveRound, summary, whoami } from "@/lib/truth-factory/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 《真相工厂》联机接口（游戏网页在 public/games/truth-factory/）。
 * 进组、看大屏、看记录都按平台账号判断；对局中的操作用进组时发的随机凭证，免去每次查库。
 */
const json = (d: unknown, status = 200) => NextResponse.json(d, { status, headers: { "Cache-Control": "no-store" } });
const lastSolo = new Map<string, number>();

async function me() {
  const u = await getUser();
  return u ? whoami(sqlite(), u.id, u.account) : null;
}

export async function GET(req: Request, { params }: { params: { op: string } }) {
  const url = new URL(req.url), E = engine();
  if (params.op === "stream") {
    const u = E.user(url.searchParams.get("tok") || "");
    const headers = { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" };
    return u ? new Response(E.stream(u), { headers }) : new Response('data:{"gone":1}\n\n', { headers });
  }
  const m = await me();
  if (params.op === "me") return json(m ? { id: m.id, name: m.name, teacher: m.teacher } : {});
  if (!m) return json({ err: "请先登录课程平台" }, 401);
  if (params.op === "class") {
    const p = pickClass(sqlite(), m, url.searchParams.get("class") || "");
    return p ? json(E.board(p.cls)) : json({ err: "没有权限看这个班" }, 403);
  }
  return json({ err: "没有这个接口" }, 404);
}

export async function POST(req: Request, { params }: { params: { op: string } }) {
  const text = await req.text();
  if (text.length > 8192) return json({ err: "内容太长" }, 413);
  let d: Record<string, unknown>;
  try { d = JSON.parse(text || "{}") || {}; } catch { return json({ err: "格式不对" }, 400); }
  const E = engine(), op = params.op;

  if (op === "in" || op === "do" || op === "leave") {
    const u = E.user(String(d.tok || ""));
    if (!u) return json({ err: "请重新进入小组" });
    if (op === "in") E.input(u, d); else if (op === "do") E.act(u, d); else E.leave(u);
    return json({});
  }

  const m = await me();
  if (!m) return json({ err: "请先登录课程平台" }, 401);
  const c = sqlite(), want = typeof d.cls === "string" ? d.cls : "";
  if (op === "join") {
    const p = pickClass(c, m, want);
    return p ? json(E.join({ uid: m.id, name: m.name, cls: p.cls, group: Number(d.g) || 1 })) : json({ err: "没有权限进这个班" }, 403);
  }
  if (op === "solo") {
    const now = Date.now();
    if (now - (lastSolo.get(m.id) || 0) < 20000) return json({}); // 一局至少一两分钟，太密的上报不收
    const qs = E.grade(d.qs);
    if (!qs.length || !E.roles.includes(String(d.role)) || !E.cases.includes(String(d.cs))) return json({ err: "记录不完整" }, 400);
    lastSolo.set(m.id, now); if (lastSolo.size > 5000) lastSolo.clear();
    const n = (v: unknown, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v)) || 0));
    saveRound({ uid: m.id, cls: m.cls, group: null, role: String(d.role), caseId: String(d.cs), win: !!d.win, crack: d.role === "chaser" ? 0 : n(d.crack, 5), save: n(d.save, 20), qs });
    return json({ ok: 1 });
  }
  if (op === "records" || op === "reset") {
    if (!m.teacher) return json({ err: "只有老师能看全班记录" }, 403);
    const p = pickClass(c, m, want);
    if (!p) return json({ err: "没有权限看这个班" }, 403);
    if (op === "reset") { E.reset(p.cls); return json({ ok: 1 }); }
    return json({ l: summary(c, { cls: p.cls }) });
  }
  return json({ err: "没有这个接口" }, 404);
}
