import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { projectOf } from "@/lib/archive";
import { contentOf, sessionOf } from "@/lib/session-content";
import { judgeQuestions } from "@/lib/judge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** AI 评委团质询本轮（D 执行环节）：5 位角色各提一问，结果存进本人作答，供回应与过程性评价使用 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: { session_no?: number; round_id?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const no = Math.round(Number(b.session_no));
  if (!contentOf(no)?.pdca?.judge) return NextResponse.json({ error: "这次课没有评委团环节" }, { status: 400 });
  const c = sqlite();
  const p = projectOf(c, user.id);
  const r = c.prepare(`select id, round_no, plan, do_note from pdca_rounds where id = ? and session_no = ? and ${p ? "project_id" : "user_id"} = ?`).get(b.round_id || "", no, p ? p.id : user.id) as { id: string; round_no: number; plan: string; do_note: string } | undefined;
  if (!r) return NextResponse.json({ error: "请先在 P 环节写好计划" }, { status: 400 });
  const key = `judge:${r.id}`;
  const old = c.prepare("select answer from session_answers where session_no = ? and item_key = ? limit 1").get(no, key) as { answer: string } | undefined;
  if (old) return NextResponse.json({ ...JSON.parse(old.answer), cached: true });
  const work = c.prepare("select title, version, stage, note from agent_works where user_id = ? and status <> 'rejected' order by created_at desc limit 1").get(user.id) as { title: string; version: string; stage: string; note: string } | undefined;
  const out = await judgeQuestions(user.id, {
    project: p?.name || "", work: work ? `${work.title} ${work.version}（${work.stage}）${work.note}` : "",
    plan: r.plan, doNote: r.do_note, session: `第 ${no} 次课 · ${sessionOf(no)?.title || ""}`,
  }, r.round_no + no);
  c.prepare("insert into session_answers (user_id, session_no, item_key, answer) values (?, ?, ?, ?)").run(user.id, no, key, JSON.stringify(out));
  return NextResponse.json(out);
}
