import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { addExternalReview } from "@/lib/fde";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
type Sq = ReturnType<typeof sqlite>;
const roleOf = (c: Sq, pid: string, uid: string) => (c.prepare("select role from project_members where project_id = ? and user_id = ?").get(pid, uid) as { role: string } | undefined)?.role;

/** 产业导师现场点评，由组长记录（导师无需登录）。组员都能看，只有组长能记录 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const pid = str(new URL(req.url).searchParams.get("project_id"), 64);
  const c = sqlite();
  const role = roleOf(c, pid, user.id);
  if (!role) return NextResponse.json({ error: "只能查看自己所在项目" }, { status: 403 });
  const items = c.prepare("select id, alias, strengths, issues, suggestion, acceptance, created_at from external_reviews where project_id = ? and kind = 'mentor' order by created_at desc").all(pid);
  return NextResponse.json({ items, canEdit: role === "owner" });
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const pid = str(b.project_id, 64);
  const c = sqlite();
  if (roleOf(c, pid, user.id) !== "owner") return NextResponse.json({ error: "只有组长可以记录导师建议" }, { status: 403 });
  const who = b.mentor === "B" ? "B" : "A";
  const strengths = str(b.strengths, 800), issues = str(b.issues, 800), suggestion = str(b.suggestion, 800);
  const acceptance = b.acceptance === "pass" || b.acceptance === "revise" ? b.acceptance : "none";
  if ((strengths + issues + suggestion).length < 8) return NextResponse.json({ error: "请至少记下导师说的一条亮点、问题或建议（不少于 8 个字）" }, { status: 400 });
  const id = addExternalReview(c, { project_id: pid, session_no: 20, kind: "mentor", author_id: user.id, alias: `产业导师 ${who}（组长现场记录）`, strengths, issues, suggestion, acceptance });
  return NextResponse.json({ ok: true, id });
}
