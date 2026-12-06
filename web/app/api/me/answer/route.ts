import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { gradeEvidenceTest } from "@/lib/archive";
import { DIRECTIONS, SESSIONS } from "@/lib/curriculum";
import { contentOf, gradeQuiz } from "@/lib/session-content";
import { projectOf } from "@/lib/archive";
import { PROFILE_ITEMS } from "@/lib/session-extra";
import { backfilledSessions } from "@/lib/backfill";

const AI_USES = ["查资料 / 讲解概念", "起草文字", "整理访谈或数据", "生成数字用户 / 质询", "写代码 / 搭智能体", "做图或做页面", "没有使用 AI"];

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOCKED = new Set(["pre_test", "post_test", "quiz_pre", "quiz_post"]); // 前后测、课堂小测提交后不能改

/** 我在各次课的作答（只返回自己的） */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const no = Number(new URL(req.url).searchParams.get("session")) || 0;
  const rows = (no
    ? sqlite().prepare("select session_no, item_key, answer, score, created_at from session_answers where user_id = ? and session_no = ? order by created_at").all(user.id, no)
    : sqlite().prepare("select session_no, item_key, answer, score, created_at from session_answers where user_id = ? order by session_no, created_at").all(user.id)) as { answer: string }[];
  for (const r of rows) { try { (r as Record<string, unknown>).answer = JSON.parse(r.answer); } catch { /* 保持原样 */ } }
  // 前 19 次课“线下已完成 · 系统补录”的课次（只是标记，没有作答）
  return NextResponse.json({ items: rows, offline: backfilledSessions(sqlite(), user.id) });
}

/**
 * 提交一次课的作答。
 *   pre_test / post_test：证据意识前后测，answer = 各题所选下标数组，由平台按答案判分；提交后锁定。
 *   direction：第 2 次课的方向选择，answer = { key, why }。
 *   reflect：一句话反思，answer = { text }。
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: { session_no?: number; item_key?: string; answer?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const no = Math.round(Number(b.session_no));
  const sess = SESSIONS.find((s) => s.no === no);
  if (!sess) return NextResponse.json({ error: "课次不存在" }, { status: 400 });
  const key = String(b.item_key || "");
  const c = sqlite();
  let answer: unknown, score: number | null = null;

  if (key === "pre_test" || key === "post_test") {
    if ((key === "pre_test" && sess.test !== "pre") || (key === "post_test" && sess.test !== "post")) return NextResponse.json({ error: "这次课没有该测验" }, { status: 400 });
    const g = gradeEvidenceTest(b.answer);
    if (!g) return NextResponse.json({ error: "请完成全部题目" }, { status: 400 });
    answer = { picks: g.picks, correct: g.correct }; score = g.score;
  } else if (key === "direction") {
    const a = (b.answer || {}) as { key?: string; why?: string };
    if (!DIRECTIONS.some((d) => d.key === a.key)) return NextResponse.json({ error: "请选择一个方向" }, { status: 400 });
    const why = String(a.why || "").trim().slice(0, 300);
    if (why.length < 5) return NextResponse.json({ error: "请用一句话写写为什么选这个方向" }, { status: 400 });
    answer = { key: a.key, why };
  } else if (key === "quiz_pre" || key === "quiz_post") {
    if (key === "quiz_post" && !c.prepare("select 1 from session_answers where user_id = ? and session_no = ? and item_key = 'quiz_pre'").get(user.id, no))
      return NextResponse.json({ error: "请先完成本次课的前测" }, { status: 400 });
    const g = gradeQuiz(no, b.answer);
    if (!g) return NextResponse.json({ error: "请完成全部题目" }, { status: 400 });
    answer = { picks: g.picks, correct: g.correct }; score = g.score;
  } else if (key === "hook") {
    const pick = Math.round(Number((b.answer as { pick?: number })?.pick));
    const opts = contentOf(no)?.hook.options || [];
    if (!(pick >= 0 && pick < opts.length)) return NextResponse.json({ error: "请选择一项" }, { status: 400 });
    answer = { pick };
  } else if (key.startsWith("task:")) {
    const tk = key.slice(5);
    if (!contentOf(no)?.tasks.some((t) => t.key === tk)) return NextResponse.json({ error: "未知的任务" }, { status: 400 });
    const text = String((b.answer as { text?: string })?.text || "").trim().slice(0, 1500);
    if (text.length < 5) return NextResponse.json({ error: "至少写 5 个字" }, { status: 400 });
    answer = { text };
  } else if (key.startsWith("peer:")) {
    // 同伴提问（公开课）：给同班另一个项目挑一个问题，匿名汇总给该项目团队
    if (!contentOf(no)?.pdca?.peer) return NextResponse.json({ error: "这次课没有同伴提问" }, { status: 400 });
    const pid = key.slice(5);
    const a = (b.answer || {}) as { question?: string; basis?: string; tried?: boolean; highlight?: string };
    const question = String(a.question || "").trim().slice(0, 200), basis = String(a.basis || "").trim().slice(0, 40);
    const tried = a.tried === true, highlight = String(a.highlight || "").trim().slice(0, 120);
    if (question.length < 5) return NextResponse.json({ error: "问题至少写 5 个字" }, { status: 400 });
    const klass = (c.prepare("select class from profiles where id = ?").get(user.id) as { class: string | null } | undefined)?.class || "";
    const ok = c.prepare("select 1 from projects p where p.id = ? and exists (select 1 from project_members m join profiles pf on pf.id = m.user_id where m.project_id = p.id and pf.class = ?)").get(pid, klass);
    if (!ok) return NextResponse.json({ error: "只能给本班的项目提问" }, { status: 400 });
    if (projectOf(c, user.id)?.id === pid) return NextResponse.json({ error: "不能给自己的项目提问" }, { status: 400 });
    answer = { project_id: pid, question, basis, tried, highlight }; // tried：现场亲手试用过；highlight：最打动我的一点
  } else if (key === "profile") {
    // 第 1 次课学情问卷：每题 1–5 分，用于学情分析，不计分
    if (no !== 1) return NextResponse.json({ error: "学情问卷在第 1 次课填写" }, { status: 400 });
    const arr = Array.isArray(b.answer) ? b.answer.map((x) => Math.round(Number(x))) : [];
    if (arr.length !== PROFILE_ITEMS.length || arr.some((x) => !(x >= 1 && x <= 5))) return NextResponse.json({ error: "请完成全部题目" }, { status: 400 });
    answer = Object.fromEntries(PROFILE_ITEMS.map((it, i) => [it.key, arr[i]]));
  } else if (key === "pre_task" || key === "post_task" || key === "ideology") {
    const text = String((b.answer as { text?: string })?.text || "").trim().slice(0, 1500);
    if (text.length < 5) return NextResponse.json({ error: "至少写 5 个字" }, { status: 400 });
    answer = { text };
  } else if (key === "ai_declare") {
    // AI 使用申报（学术诚信）：本次课用 AI 做了什么、哪些判断是自己做的
    const a = (b.answer || {}) as { uses?: string[]; judged?: string };
    const uses = (Array.isArray(a.uses) ? a.uses : []).filter((u) => AI_USES.includes(u)).slice(0, AI_USES.length);
    const judged = String(a.judged || "").trim().slice(0, 500);
    if (!uses.length) return NextResponse.json({ error: "请至少选择一项（没用就选“没有使用 AI”）" }, { status: 400 });
    if (!uses.includes("没有使用 AI") && judged.length < 5) return NextResponse.json({ error: "请写一句：哪些判断是你自己做的、你核对了什么" }, { status: 400 });
    answer = { uses, judged };
  } else if (key === "reflect") {
    const text = String((b.answer as { text?: string })?.text || "").trim().slice(0, 500);
    if (text.length < 5) return NextResponse.json({ error: "反思至少写 5 个字" }, { status: 400 });
    answer = { text };
  } else return NextResponse.json({ error: "未知的作答项" }, { status: 400 });

  const old = c.prepare("select id from session_answers where user_id = ? and session_no = ? and item_key = ?").get(user.id, no, key) as { id: number } | undefined;
  if (old && LOCKED.has(key)) return NextResponse.json({ error: "测验已提交，不能修改" }, { status: 409 });
  if (old) c.prepare("update session_answers set answer = ?, updated_at = ? where id = ?").run(JSON.stringify(answer), new Date().toISOString(), old.id);
  else c.prepare("insert into session_answers (user_id, session_no, item_key, answer, score) values (?, ?, ?, ?, ?)").run(user.id, no, key, JSON.stringify(answer), score);
  return NextResponse.json({ ok: true, score });
}
