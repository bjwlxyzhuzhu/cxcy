import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite, type Sqlite } from "@/lib/db";
import { projectOf } from "@/lib/archive";
import { contentOf } from "@/lib/session-content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Round = { id: string; round_no: number; phase: string; plan: string; do_note: string; check_result: string | null; check_basis: string; act_note: string; created_at: string; updated_at: string };
const NEXT: Record<string, string> = { p: "d", d: "c", c: "a", a: "done" };

/** 团队共用：有项目时按项目记录（队友都能推进），否则按个人 */
function owner(c: Sqlite, userId: string) {
  const p = projectOf(c, userId);
  return p ? { col: "project_id", val: p.id, project: p } : { col: "user_id", val: userId, project: null };
}

function rounds(c: Sqlite, userId: string, no: number): Round[] {
  const o = owner(c, userId);
  return c.prepare(`select id, round_no, phase, plan, do_note, check_result, check_basis, act_note, created_at, updated_at from pdca_rounds where ${o.col} = ? and session_no = ? order by round_no`).all(o.val, no) as Round[];
}

/** 本次上机课的 PDCA 轮次；公开课另返回：本班可提问的项目、我已提的问题、同伴给本队的问题（匿名） */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const no = Math.round(Number(new URL(req.url).searchParams.get("session")));
  const ct = contentOf(no);
  if (!ct?.pdca) return NextResponse.json({ error: "这次课没有 PDCA 闯关" }, { status: 400 });
  const c = sqlite();
  const o = owner(c, user.id);
  const list = rounds(c, user.id, no);
  // 评委团质询按轮次共享给全队
  const judges = list.flatMap((r) => {
    const j = c.prepare("select answer from session_answers where session_no = ? and item_key = ? order by created_at limit 1").get(no, `judge:${r.id}`) as { answer: string } | undefined;
    return j ? [{ round: r.id, ...JSON.parse(j.answer) }] : [];
  });
  let peer = null;
  if (ct.pdca.peer) {
    const klass = (c.prepare("select class from profiles where id = ?").get(user.id) as { class: string | null } | undefined)?.class || "";
    const projects = ((klass ? c.prepare(
      // 与作品展台“闪电路演”同一顺序：按组号排，名字前带“第 N 组”
      `select p.id, p.name, p.group_no from projects p where exists (select 1 from project_members m join profiles pf on pf.id = m.user_id where m.project_id = p.id and pf.class = ?) order by coalesce(p.group_no, 99), p.created_at`,
    ).all(klass) : []) as { id: string; name: string; group_no: number | null }[]).map((p) => ({ id: p.id, name: (p.group_no ? `第 ${p.group_no} 组 · ` : "") + p.name }));
    const mine = (c.prepare("select answer from session_answers where user_id = ? and session_no = ? and item_key like 'peer:%'").all(user.id, no) as { answer: string }[]).map((r) => JSON.parse(r.answer));
    const toUs = o.project ? (c.prepare("select answer from session_answers where session_no = ? and item_key = ? order by created_at").all(no, `peer:${o.project.id}`) as { answer: string }[]).map((r) => { const a = JSON.parse(r.answer); return { question: a.question, basis: a.basis, tried: !!a.tried, highlight: a.highlight || "" }; }) : [];
    // 每个项目最新的一个可访问作品版本：同伴可以直接打开试用
    const work = c.prepare("select w.id, w.title, w.version, w.url from agent_works w join project_members m on m.user_id = w.user_id where m.project_id = ? and w.url <> '' and w.status <> 'rejected' order by w.created_at desc limit 1");
    peer = { projects: projects.filter((p) => p.id !== o.project?.id).map((p) => ({ ...p, work: (work.get(p.id) as { id: string; title: string; version: string; url: string } | undefined) || null })), mine, toUs };
  }
  return NextResponse.json({ project: o.project, rounds: list, max: ct.pdca.rounds, judges, peer });
}

/**
 * 推进一步：plan（新开一轮，写计划）→ do → check → act（本轮锁定）。
 * 每一步只能填当前所在环节；完成的轮次不能修改，下一轮新开（版本不覆盖）。
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: { session_no?: number; action?: string; id?: string; text?: string; result?: string; basis?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const no = Math.round(Number(b.session_no));
  const ct = contentOf(no);
  if (!ct?.pdca) return NextResponse.json({ error: "这次课没有 PDCA 闯关" }, { status: 400 });
  const c = sqlite();
  const o = owner(c, user.id);
  const list = rounds(c, user.id, no);
  const text = String(b.text || "").trim().slice(0, 2000);
  const now = new Date().toISOString();

  if (b.action === "plan") {
    if (list.some((r) => r.phase !== "done")) return NextResponse.json({ error: "上一轮还没走完" }, { status: 409 });
    if (list.length >= Math.max(ct.pdca.rounds, 6)) return NextResponse.json({ error: "本次课的轮次已用完" }, { status: 400 });
    if (text.length < 5) return NextResponse.json({ error: "计划至少写 5 个字" }, { status: 400 });
    const r = c.prepare("insert into pdca_rounds (project_id, user_id, session_no, round_no, phase, plan) values (?, ?, ?, ?, 'd', ?) returning id")
      .get(o.project?.id || null, user.id, no, list.length + 1, text) as { id: string };
    return NextResponse.json({ ok: true, id: r.id });
  }
  const cur = list.find((r) => r.id === b.id);
  if (!cur) return NextResponse.json({ error: "轮次不存在" }, { status: 404 });
  const want = { do: "d", check: "c", act: "a" }[String(b.action)];
  if (!want) return NextResponse.json({ error: "未知操作" }, { status: 400 });
  if (cur.phase !== want) return NextResponse.json({ error: cur.phase === "done" ? "这一轮已完成，不能修改" : "请按 P → D → C → A 的顺序完成" }, { status: 409 });
  if (want === "c") {
    const result = ["achieved", "not_achieved", "insufficient"].includes(String(b.result)) ? String(b.result) : "";
    const basis = String(b.basis || "").trim().slice(0, 2000);
    if (!result) return NextResponse.json({ error: "请选择检查结论" }, { status: 400 });
    if (basis.length < 5) return NextResponse.json({ error: "请写出判断的依据（证据）" }, { status: 400 });
    c.prepare("update pdca_rounds set check_result = ?, check_basis = ?, phase = 'a', updated_at = ? where id = ?").run(result, basis, now, cur.id);
  } else {
    if (text.length < 5) return NextResponse.json({ error: "至少写 5 个字" }, { status: 400 });
    c.prepare(`update pdca_rounds set ${want === "d" ? "do_note" : "act_note"} = ?, phase = ?, updated_at = ? where id = ?`).run(text, NEXT[want], now, cur.id);
  }
  return NextResponse.json({ ok: true });
}
