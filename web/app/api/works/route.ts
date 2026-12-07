import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite, type Sqlite } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope } from "@/lib/classes";
import { awardReview, awardAdopted, pointsOf, qualified, ownersOf, RULES, type ReviewRow } from "@/lib/points";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 作品广场：同学试用彼此的智能体作品并点评，点评者与作品团队获得贡献值（规则见 lib/points.ts）。
 * 点评对作品团队匿名（只显示“同学 #n”）；页面不出现真实姓名。
 *   GET  → 可试用的作品（每个作品取最新的可访问版本）、我的点评、我的作品收到的点评、我的贡献值
 *   POST { action: "review", work_id, tried, rating, basis, question, highlight, session_no? } 发表 / 修改点评
 *   POST { action: "adopt", review_id, reply } 作品团队标记“有用并采纳”并回应
 *   POST { action: "hide", review_id, hidden } 教师隐藏不当点评
 */
type Work = { id: string; user_id: string; project_id: string | null; title: string; version: string; url: string; stage: string; note: string; screenshot: string; created_at: string; project: string | null };

function latestWorks(c: Sqlite): Work[] {
  const rows = c.prepare(
    `select w.id, w.user_id, w.project_id, w.title, w.version, w.url, w.stage, w.note, w.screenshot, w.created_at, p.name project
     from agent_works w left join projects p on p.id = w.project_id
     where w.url <> '' and w.status <> 'rejected' order by w.created_at desc`,
  ).all() as Work[];
  const seen = new Set<string>(), out: Work[] = [];
  for (const w of rows) { const k = `${w.project_id || w.user_id}|${w.title}`; if (!seen.has(k)) { seen.add(k); out.push(w); } }
  return out;
}
const isMember = (c: Sqlite, userId: string, w: { user_id: string; project_id: string | null }) =>
  w.user_id === userId || (!!w.project_id && !!c.prepare("select 1 from project_members where project_id = ? and user_id = ?").get(w.project_id, userId));

// 作品所属小组：组号、组长、组员（只露姓，如“张*”；不显示学号和全名）
const mask = (n: string | null) => { const t = (n || "").trim(); return t ? `${[...t][0]}*` : "同学"; };
function teamOf(c: Sqlite, projectId: string | null) {
  if (!projectId) return null;
  const p = c.prepare("select group_no from projects where id = ?").get(projectId) as { group_no: number | null } | undefined;
  const ms = c.prepare(
    `select m.role, f.name from project_members m left join profiles f on f.id = m.user_id where m.project_id = ? order by m.role = 'owner' desc, m.joined_at`
  ).all(projectId) as { role: string; name: string | null }[];
  return { group_no: p?.group_no ?? null, lead: ms.filter((m) => m.role === "owner").map((m) => mask(m.name))[0] || "", members: ms.filter((m) => m.role !== "owner").map((m) => mask(m.name)), count: ms.length };
}

export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  const works = latestWorks(c);
  const teacher = isTeacherSync(c, user.id);
  // 教师看得到被隐藏的点评（便于恢复），学生只看未隐藏的
  const revQ = c.prepare(`select * from work_reviews where project_id is ? and work_id in (select id from agent_works where title = ? and (project_id is ? or user_id = ?)) ${teacher ? "" : "and hidden = 0"} order by created_at`);
  const items = works.map((w) => {
    const all = revQ.all(w.project_id, w.title, w.project_id, w.user_id) as ReviewRow[];
    const rs = all.filter((r) => !r.hidden);
    const q = rs.filter(qualified);
    const mine = isMember(c, user.id, w);
    const myReview = (c.prepare("select * from work_reviews where work_id = ? and reviewer_id = ?").get(w.id, user.id) as ReviewRow | undefined) || null;
    return {
      id: w.id, title: w.title, version: w.version, url: w.url, stage: w.stage, note: w.note, screenshot: w.screenshot, project: w.project || "个人作品", project_id: w.project_id, team: teamOf(c, w.project_id),
      mine, myReview,
      stats: { reviews: q.length, tried: rs.filter((r) => r.tried).length, avg: q.length ? Math.round((q.reduce((s, r) => s + Number(r.rating), 0) / q.length) * 10) / 10 : null, adopted: rs.filter((r) => r.verdict === "adopted").length },
      // 只有作品团队能看到完整点评列表（点评者匿名编号）；其他人只看问题类型与亮点
      reviews: mine || teacher ? (teacher ? all : rs).map((r, i) => ({ id: r.id, n: i + 1, tried: !!r.tried, rating: r.rating, basis: r.basis, question: r.question, highlight: r.highlight, verdict: r.verdict, reply: r.reply, valid: qualified(r), hidden: !!r.hidden }))
        : rs.filter((r) => r.highlight).slice(-3).map((r) => ({ highlight: r.highlight })),
    };
  });
  return NextResponse.json({ items, points: pointsOf(c, user.id), rules: RULES, teacher });
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: { action?: string; work_id?: string; review_id?: string; tried?: boolean; rating?: number; basis?: string; question?: string; highlight?: string; session_no?: number; reply?: string; hidden?: boolean };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const c = sqlite();
  const now = new Date().toISOString();

  if (b.action === "review") {
    const w = c.prepare("select id, user_id, project_id, url, status from agent_works where id = ?").get(b.work_id || "") as { id: string; user_id: string; project_id: string | null; url: string; status: string } | undefined;
    if (!w || !w.url || w.status === "rejected") return NextResponse.json({ error: "作品不存在或不可试用" }, { status: 404 });
    if (isMember(c, user.id, w)) return NextResponse.json({ error: "不能点评自己团队的作品" }, { status: 400 });
    const rating = Math.round(Number(b.rating));
    const r = {
      tried: b.tried === true ? 1 : 0, rating: rating >= 1 && rating <= 5 ? rating : null,
      basis: String(b.basis || "").trim().slice(0, 40), question: String(b.question || "").trim().slice(0, 400), highlight: String(b.highlight || "").trim().slice(0, 160),
    };
    if (r.question.length < 2 && r.highlight.length < 2) return NextResponse.json({ error: "请写下你的问题或建议" }, { status: 400 });
    const sess = Number(b.session_no) >= 1 && Number(b.session_no) <= 22 ? Math.round(Number(b.session_no)) : null;
    const old = c.prepare("select id, verdict from work_reviews where work_id = ? and reviewer_id = ?").get(w.id, user.id) as { id: string; verdict: string } | undefined;
    if (old?.verdict === "adopted") return NextResponse.json({ error: "这条点评已被作品团队采纳，不能再修改" }, { status: 409 });
    let id: string;
    if (old) { c.prepare("update work_reviews set tried = ?, rating = ?, basis = ?, question = ?, highlight = ?, session_no = coalesce(?, session_no), updated_at = ? where id = ?").run(r.tried, r.rating, r.basis, r.question, r.highlight, sess, now, old.id); id = old.id; }
    else id = (c.prepare("insert into work_reviews (work_id, project_id, reviewer_id, session_no, tried, rating, basis, question, highlight) values (?, ?, ?, ?, ?, ?, ?, ?, ?) returning id").get(w.id, w.project_id, user.id, sess, r.tried, r.rating, r.basis, r.question, r.highlight) as { id: string }).id;
    // 课堂互评（如第 20 次课）同时记入该课次的同伴提问，课堂大屏与展台统计沿用
    if (sess && w.project_id) {
      const key = `peer:${w.project_id}`, ans = JSON.stringify({ project_id: w.project_id, question: r.question, basis: r.basis, tried: !!r.tried, highlight: r.highlight });
      const pa = c.prepare("select id from session_answers where user_id = ? and session_no = ? and item_key = ?").get(user.id, sess, key) as { id: number } | undefined;
      if (pa) c.prepare("update session_answers set answer = ?, updated_at = ? where id = ?").run(ans, now, pa.id);
      else c.prepare("insert into session_answers (user_id, session_no, item_key, answer) values (?, ?, ?, ?)").run(user.id, sess, key, ans);
    }
    const row = c.prepare("select * from work_reviews where id = ?").get(id) as ReviewRow;
    const got = awardReview(c, row);
    return NextResponse.json({ ok: true, id, valid: qualified(row), points: got, hint: qualified(row) ? "" : `要成为有效点评：亲手试用、打分、选问题类型、问题不少于 ${RULES.minText} 个字` });
  }

  if (b.action === "adopt") {
    const r = c.prepare("select * from work_reviews where id = ?").get(b.review_id || "") as ReviewRow | undefined;
    if (!r) return NextResponse.json({ error: "点评不存在" }, { status: 404 });
    if (!ownersOf(c, r.work_id).includes(user.id)) return NextResponse.json({ error: "只有作品团队可以采纳点评" }, { status: 403 });
    const reply = String(b.reply || "").trim().slice(0, 400);
    if (reply.length < RULES.minText) return NextResponse.json({ error: `请写下回应：改了什么、依据是什么（不少于 ${RULES.minText} 个字）` }, { status: 400 });
    if (!qualified(r)) return NextResponse.json({ error: "这条点评还不是有效点评，不能采纳" }, { status: 400 });
    c.prepare("update work_reviews set verdict = 'adopted', reply = ?, updated_at = ? where id = ?").run(reply, now, r.id);
    awardAdopted(c, { ...r, verdict: "adopted", reply }, user.id);
    return NextResponse.json({ ok: true });
  }

  if (b.action === "hide") {
    if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
    const r = c.prepare("select v.id, pf.class from work_reviews v join profiles pf on pf.id = v.reviewer_id where v.id = ?").get(b.review_id || "") as { id: string; class: string | null } | undefined;
    if (!r) return NextResponse.json({ error: "点评不存在" }, { status: 404 });
    const scope = classScope(c, user.id);
    if (!scope.all && !scope.classes.includes(r.class || "")) return NextResponse.json({ error: "这不是你班级学生的点评" }, { status: 403 });
    c.prepare("update work_reviews set hidden = ?, updated_at = ? where id = ?").run(b.hidden === false ? 0 : 1, now, r.id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
