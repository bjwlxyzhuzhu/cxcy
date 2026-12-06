import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope, scopeClassOptions } from "@/lib/classes";
import { judgeQuestions } from "@/lib/judge";
import { SESSIONS } from "@/lib/curriculum";
import { addExternalReview, checkup, ontologyGraph, briefForView, evalSummary } from "@/lib/fde";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Peer = { question: string; basis: string; tried?: boolean; highlight?: string };

/**
 * 作品展台（教师投屏）：本班各项目最新的智能体作品、同伴现场试用与提问统计（匿名），以及评委团当众质询。
 * 只返回项目名与作品信息，不返回学生姓名或学号。
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  const scope = classScope(c, user.id);
  const classes = scopeClassOptions(c, scope);
  const url = new URL(req.url);
  const pick = url.searchParams.get("class") || classes[0] || "";
  if (pick && !scope.all && !scope.classes.includes(pick)) return NextResponse.json({ error: "这不是你的班级" }, { status: 403 });
  const no = Math.min(22, Math.max(1, Number(url.searchParams.get("session")) || 20));

  const projects = (pick ? c.prepare(
    `select p.id, p.name, p.group_no, (select count(*) from project_members m where m.project_id = p.id) members from projects p
     where exists (select 1 from project_members m join profiles pf on pf.id = m.user_id where m.project_id = p.id and pf.class = ?) order by coalesce(p.group_no, 99), p.created_at`,
  ).all(pick) : []) as { id: string; name: string; group_no: number | null; members: number }[];
  const workQ = c.prepare("select w.title, w.version, w.url, w.stage, w.status, w.note from agent_works w join project_members m on m.user_id = w.user_id where m.project_id = ? and w.status <> 'rejected' order by w.created_at desc limit 1");
  const versionsQ = c.prepare("select count(*) n from agent_works w join project_members m on m.user_id = w.user_id where m.project_id = ? and w.status <> 'rejected'");
  const peerQ = c.prepare("select answer from session_answers where session_no = ? and item_key = ? order by created_at desc");
  const judgeQ = c.prepare("select answer from session_answers where user_id = ? and session_no = ? and item_key = ?");
  const items = projects.map((p) => {
    const peers = (peerQ.all(no, `peer:${p.id}`) as { answer: string }[]).map((r) => JSON.parse(r.answer) as Peer);
    const basis: Record<string, number> = {};
    for (const x of peers) if (x.basis) basis[x.basis] = (basis[x.basis] || 0) + 1;
    const j = judgeQ.get(user.id, no, `showjudge:${p.id}`) as { answer: string } | undefined;
    return {
      id: p.id, name: (p.group_no ? `第 ${p.group_no} 组 · ` : "") + p.name, members: Number(p.members),
      work: (workQ.get(p.id) as Record<string, string> | undefined) || null,
      versions: Number((versionsQ.get(p.id) as { n: number }).n),
      peer: { total: peers.length, tried: peers.filter((x) => x.tried).length, basis, highlights: peers.map((x) => x.highlight).filter(Boolean).slice(0, 8), questions: peers.map((x) => ({ q: x.question, basis: x.basis })).slice(0, 12) },
      judge: j ? JSON.parse(j.answer) : null,
      brief: briefForView(c, p.id), graph: ontologyGraph(c, p.id), checkup: checkup(c, p.id), eval: evalSummary(c, p.id, no),
    };
  });
  return NextResponse.json({ classes, pick, session: no, title: SESSIONS.find((s) => s.no === no)?.title || "", items });
}

/** 评委团当众质询某个作品：{ project_id, session_no }，结果缓存在教师本人名下，重复点击直接返回；{ refresh: true } 重新质询 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  let b: { action?: string; project_id?: string; session_no?: number; refresh?: boolean; kind?: string; alias?: string; strengths?: string; issues?: string; suggestion?: string; acceptance?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const no = Math.min(22, Math.max(1, Math.round(Number(b.session_no)) || 20));
  const scope = classScope(c, user.id);
  const p = c.prepare("select id, name from projects where id = ?").get(b.project_id || "") as { id: string; name: string } | undefined;
  if (!p) return NextResponse.json({ error: "项目不存在" }, { status: 404 });
  if (!scope.all) {
    const ok = c.prepare(`select 1 from project_members m join profiles pf on pf.id = m.user_id where m.project_id = ? and pf.class in (${scope.classes.map(() => "?").join(",")})`).get(p.id, ...scope.classes);
    if (!ok) return NextResponse.json({ error: "这不是你班级的项目" }, { status: 403 });
  }
  // 教师评价 / 代录产业导师点评（腾讯会议口头点评由助教或教师代录，标注为导师）
  if (b.action === "review") {
    const strengths = String(b.strengths || "").trim(), issues = String(b.issues || "").trim(), suggestion = String(b.suggestion || "").trim();
    if (strengths.length + issues.length + suggestion.length < 6) return NextResponse.json({ error: "请至少写一点亮点、问题或建议" }, { status: 400 });
    const kind = b.kind === "mentor" ? "mentor" : "teacher";
    const alias = String(b.alias || (kind === "mentor" ? "产业导师（代录）" : "任课教师")).trim().slice(0, 30);
    const acceptance = b.acceptance === "pass" || b.acceptance === "revise" ? b.acceptance : "none";
    const id = addExternalReview(c, { project_id: p.id, session_no: no, kind, author_id: user.id, alias, strengths, issues, suggestion, acceptance });
    return NextResponse.json({ ok: true, id });
  }
  const key = `showjudge:${p.id}`;
  const old = c.prepare("select id, answer from session_answers where user_id = ? and session_no = ? and item_key = ?").get(user.id, no, key) as { id: number; answer: string } | undefined;
  if (old && !b.refresh) return NextResponse.json(JSON.parse(old.answer));
  const w = c.prepare("select w.title, w.version, w.stage, w.note from agent_works w join project_members m on m.user_id = w.user_id where m.project_id = ? and w.status <> 'rejected' order by w.created_at desc limit 1").get(p.id) as { title: string; version: string; stage: string; note: string } | undefined;
  const plan = (c.prepare("select plan, do_note from pdca_rounds where project_id = ? order by updated_at desc limit 1").get(p.id) as { plan: string; do_note: string } | undefined);
  const out = await judgeQuestions(user.id, {
    project: p.name, work: w ? `${w.title} ${w.version}（${w.stage}）${w.note}` : "", plan: plan?.plan || "作品现场演示", doNote: plan?.do_note || "",
    session: `第 ${no} 次课 · ${SESSIONS.find((s) => s.no === no)?.title || ""} · 作品展台当众质询`,
  }, no + p.name.length);
  if (old) c.prepare("update session_answers set answer = ?, updated_at = ? where id = ?").run(JSON.stringify(out), new Date().toISOString(), old.id);
  else c.prepare("insert into session_answers (user_id, session_no, item_key, answer) values (?, ?, ?, ?)").run(user.id, no, key, JSON.stringify(out));
  return NextResponse.json(out);
}
