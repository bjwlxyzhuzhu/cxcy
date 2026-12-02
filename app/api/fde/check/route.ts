import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope } from "@/lib/classes";
import { checkAnswerable } from "@/lib/ontoCheck";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function canSee(c: ReturnType<typeof sqlite>, userId: string, pid: string): "member" | "teacher" | null {
  if (c.prepare("select 1 from project_members where project_id = ? and user_id = ?").get(pid, userId)) return "member";
  if (!isTeacherSync(c, userId)) return null;
  const s = classScope(c, userId);
  if (s.all) return "teacher";
  return c.prepare(`select 1 from project_members m join profiles pf on pf.id = m.user_id where m.project_id = ? and pf.class in (${s.classes.map(() => "?").join(",")})`).get(pid, ...s.classes) ? "teacher" : null;
}

/** 本体验证记录（本项目最近 20 条） */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const pid = new URL(req.url).searchParams.get("project_id") || "";
  const c = sqlite();
  if (!canSee(c, user.id, pid)) return NextResponse.json({ error: "无权查看" }, { status: 403 });
  const rows = c.prepare("select payload, created_at from evidence_events where kind = 'onto_check' and project_id = ? order by created_at desc limit 20").all(pid) as { payload: string; created_at: string }[];
  return NextResponse.json({ items: rows.map((r) => ({ ...JSON.parse(String(r.payload)), created_at: r.created_at })) });
}

/** 用一个真实问题检验项目本体（规则匹配，不调用模型、不打分）；团队成员的检验会留档 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: { project_id?: string; question?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const pid = b.project_id || "", q = String(b.question || "").trim().slice(0, 200);
  const c = sqlite();
  const who = canSee(c, user.id, pid);
  if (!who) return NextResponse.json({ error: "无权操作" }, { status: 403 });
  if (q.length < 4) return NextResponse.json({ error: "请写一个完整的问题" }, { status: 400 });
  const r = checkAnswerable(c, pid, q);
  if (who === "member") {
    const lite = { question: r.question, coverage: r.coverage, answerable: r.answerable, missing: r.terms.filter((t) => !t.covered).map((t) => t.term) };
    c.prepare("insert into evidence_events (user_id, project_id, kind, title, payload) values (?, ?, 'onto_check', ?, ?)").run(user.id, pid, `本体验证：${q.slice(0, 40)}`, JSON.stringify(lite));
  }
  return NextResponse.json(r);
}
