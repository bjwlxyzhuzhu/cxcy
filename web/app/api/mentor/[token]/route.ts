import { NextResponse } from "next/server";
import { sqlite } from "@/lib/db";
import { mentorLink, classProjects, ontologyGraph, checkup, briefForView, addExternalReview } from "@/lib/fde";
import { qualified, type ReviewRow } from "@/lib/points";
import { SESSIONS } from "@/lib/curriculum";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 产业导师免登录入口（凭教师生成的链接口令）：只读本班项目的作品、任务书（不含需求方证明）、本体图、体检与同伴点评摘要，
 * 提交点评与验收意见。不返回任何学生姓名、学号。
 */
export async function GET(_req: Request, { params }: { params: { token: string } }) {
  const c = sqlite();
  const l = mentorLink(c, params.token);
  if (!l) return NextResponse.json({ error: "链接无效或已过期，请联系任课教师" }, { status: 404 });
  const s = SESSIONS.find((x) => x.no === l.session_no);
  const items = classProjects(c, l.class).map((p) => {
    const rs = (c.prepare("select * from work_reviews where project_id = ? and hidden = 0").all(p.id) as ReviewRow[]).filter(qualified);
    const basis: Record<string, number> = {};
    for (const r of rs) if (r.basis) basis[r.basis] = (basis[r.basis] || 0) + 1;
    // 课堂同伴提问（作品没有链接时记在 session_answers，item_key = peer:项目id）也算进来，只取问题文字，不带提问人
    const asks = (c.prepare("select answer from session_answers where item_key = ? order by created_at").all(`peer:${p.id}`) as { answer: string }[])
      .map((r) => { try { return JSON.parse(r.answer) as { question?: string; basis?: string }; } catch { return {}; } }).filter((a) => String(a.question || "").trim());
    for (const a of asks) if (a.basis) basis[a.basis] = (basis[a.basis] || 0) + 1;
    const questions = [...rs.map((r) => r.question), ...asks.map((a) => String(a.question))];
    const mine = c.prepare("select strengths, issues, suggestion, acceptance, created_at from external_reviews where project_id = ? and link_id = ? order by created_at desc").all(p.id, l.id);
    return { ...p, brief: briefForView(c, p.id), graph: ontologyGraph(c, p.id), checkup: checkup(c, p.id), peer: { count: questions.length, basis, questions: questions.slice(-6) }, mine };
  });
  return NextResponse.json({ alias: l.alias, session: l.session_no, title: s?.title || "", expires_at: l.expires_at, items });
}

export async function POST(req: Request, { params }: { params: { token: string } }) {
  const c = sqlite();
  const l = mentorLink(c, params.token);
  if (!l) return NextResponse.json({ error: "链接无效或已过期" }, { status: 404 });
  let b: { project_id?: string; strengths?: string; issues?: string; suggestion?: string; acceptance?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  if (!classProjects(c, l.class).some((p) => p.id === b.project_id)) return NextResponse.json({ error: "项目不存在" }, { status: 404 });
  const strengths = String(b.strengths || "").trim(), issues = String(b.issues || "").trim(), suggestion = String(b.suggestion || "").trim();
  if (strengths.length + issues.length + suggestion.length < 10) return NextResponse.json({ error: "请至少写一点亮点、问题或建议" }, { status: 400 });
  const n = Number((c.prepare("select count(*) n from external_reviews where link_id = ?").get(l.id) as { n: number }).n);
  if (n >= 60) return NextResponse.json({ error: "这个链接的点评次数已达上限" }, { status: 429 });
  const acceptance = b.acceptance === "pass" || b.acceptance === "revise" ? b.acceptance : "none";
  const id = addExternalReview(c, { project_id: b.project_id!, session_no: l.session_no, kind: "mentor", link_id: l.id, alias: l.alias, strengths, issues, suggestion, acceptance });
  return NextResponse.json({ ok: true, id });
}
