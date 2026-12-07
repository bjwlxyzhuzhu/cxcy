import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { getUser } from "@/lib/auth";
import { sqlite, tx } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope } from "@/lib/classes";
import { resolveDbPath } from "../../../../db/migrate.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 演练 → 正式上课。
 * 默认每个班的每一次课都处于“演练模式”：学生可以提前熟悉环境，课堂上产生的数据都只是练习。
 * 教师点“正式上课”时，一键清除该班该次课的课堂数据，然后照常“开始上课”。
 *
 * 清除（只限本班学生、本次课）：
 *   课堂作答（导入、前测、后测、反思、AI 使用申报、给同伴挑的问题等，session_answers）
 *   作品试用点评与由此获得的贡献值（work_reviews + point_ledger）
 *   本次课的 PDCA 记录及其评委提问、作品展台 AI 评委团的提问
 *   本次课录入的产业导师 / 教师点评（external_reviews）
 *   演练时的课堂实录（lesson_sessions）
 * 保留：账号与名单、分组与项目、作品链接、项目本体与已认证资料、导师链接、往期课次与对局等课前准备的数据。
 * 删除前先把要删的记录整行导出到数据库目录下的 backups/，需要时可据此恢复。
 * 状态记在 app_config（formal:<班级>:<课次>），不改表结构。
 */

type Plan = { label: string; table: string; where: string; args: unknown[] };

function scopeOk(c: ReturnType<typeof sqlite>, userId: string, klass: string) {
  const s = classScope(c, userId);
  return s.all || s.classes.includes(klass);
}

function plans(c: ReturnType<typeof sqlite>, klass: string, no: number): { plans: Plan[]; students: number; projects: number } {
  const S = (c.prepare("select id from profiles where role = 'student' and class = ?").all(klass) as { id: string }[]).map((r) => r.id);
  const P = S.length
    ? (c.prepare(`select distinct project_id id from project_members where user_id in (${S.map(() => "?").join(",")})`).all(...S) as { id: string }[]).map((r) => r.id)
    : [];
  const inS = S.map(() => "?").join(",") || "null", inP = P.map(() => "?").join(",") || "null";
  const rounds = (c.prepare(`select id from pdca_rounds where session_no = ? and (project_id in (${inP}) or user_id in (${inS}))`).all(no, ...P, ...S) as { id: string }[]).map((r) => r.id);
  const reviews = (c.prepare(`select id from work_reviews where session_no = ? and reviewer_id in (${inS})`).all(no, ...S) as { id: string }[]).map((r) => r.id);
  const judgeKeys = [...rounds.map((id) => `judge:${id}`), ...P.map((id) => `showjudge:${id}`)];
  const inR = reviews.map(() => "?").join(",") || "null";
  return {
    students: S.length, projects: P.length,
    plans: [
      { label: "课堂作答（导入、前测后测、同伴提问、反思、AI 使用申报等）", table: "session_answers", where: `session_no = ? and user_id in (${inS})`, args: [no, ...S] },
      { label: "AI 评委团提问（作品展台、PDCA）", table: "session_answers", where: `session_no = ? and item_key in (${judgeKeys.map(() => "?").join(",") || "null"})`, args: [no, ...judgeKeys] },
      { label: "作品试用点评带来的贡献值", table: "point_ledger", where: `ref_id in (${inR})`, args: [...reviews] },
      { label: "作品试用点评", table: "work_reviews", where: `id in (${inR})`, args: [...reviews] },
      { label: "PDCA 记录", table: "pdca_rounds", where: `id in (${rounds.map(() => "?").join(",") || "null"})`, args: [...rounds] },
      { label: "产业导师 / 教师课堂点评", table: "external_reviews", where: `session_no = ? and project_id in (${inP})`, args: [no, ...P] },
      { label: "演练时的课堂实录", table: "lesson_sessions", where: "class = ? and unit_no = ?", args: [klass, no] },
    ],
  };
}

const keyOf = (klass: string, no: number) => `formal:${klass}:${no}`;
const getState = (c: ReturnType<typeof sqlite>, klass: string, no: number) => {
  const r = c.prepare("select value from app_config where key = ?").get(keyOf(klass, no)) as { value: string } | undefined;
  if (!r) return null;
  try { return JSON.parse(String(r.value)) as { at: string; removed: number; backup: string }; } catch { return null; }
};

async function guard(req: Request, body?: { class?: string; session_no?: number }) {
  const user = await getUser();
  if (!user) return { err: NextResponse.json({ error: "未登录" }, { status: 401 }) };
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return { err: NextResponse.json({ error: "仅教师可用" }, { status: 403 }) };
  const u = new URL(req.url);
  const klass = String(body?.class ?? u.searchParams.get("class") ?? "").trim();
  const no = Math.round(Number(body?.session_no ?? u.searchParams.get("session")));
  if (!klass || !(no >= 1 && no <= 22)) return { err: NextResponse.json({ error: "请选择班级和课次" }, { status: 400 }) };
  if (!scopeOk(c, user.id, klass)) return { err: NextResponse.json({ error: "只能操作自己的班级" }, { status: 403 }) };
  return { c, user, klass, no };
}

/** 预览：当前是演练还是正式；若切换为正式会清除哪些数据、各多少条 */
export async function GET(req: Request) {
  const g = await guard(req);
  if ("err" in g) return g.err;
  const { c, klass, no } = g;
  const formal = getState(c, klass, no);
  const p = plans(c, klass, no);
  const items = p.plans.map((x) => ({ label: x.label, n: Number((c.prepare(`select count(*) n from ${x.table} where ${x.where}`).get(...(x.args as never[])) as { n: number }).n) }));
  return NextResponse.json({ class: klass, session_no: no, formal, students: p.students, projects: p.projects, items, total: items.reduce((s, x) => s + x.n, 0) });
}

/** 正式上课：备份并清除本班本次课的演练数据，之后这一次课不再是演练 */
export async function POST(req: Request) {
  let b: { class?: string; session_no?: number; confirm?: boolean };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const g = await guard(req, b);
  if ("err" in g) return g.err;
  const { c, user, klass, no } = g;
  if (!b.confirm) return NextResponse.json({ error: "请先确认" }, { status: 400 });
  if (getState(c, klass, no)) return NextResponse.json({ error: "这一次课已经是正式上课，不会再清除数据" }, { status: 409 });

  const p = plans(c, klass, no);
  // 先整行导出备份，再在一个事务里删除
  const dump: Record<string, unknown[]> = {};
  for (const x of p.plans) (dump[x.table] ||= []).push(...(c.prepare(`select * from ${x.table} where ${x.where}`).all(...(x.args as never[])) as unknown[]));
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(path.dirname(resolveDbPath()), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `rehearsal_${klass.replace(/[\\/:*?"<>|\s]/g, "_")}_第${no}次课_${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify({ class: klass, session_no: no, at: new Date().toISOString(), by: user.id, rows: dump }), "utf8");

  let removed = 0;
  const items: { label: string; n: number }[] = [];
  tx((x) => {
    for (const pl of p.plans) {
      const n = Number(x.prepare(`delete from ${pl.table} where ${pl.where}`).run(...(pl.args as never[])).changes);
      items.push({ label: pl.label, n }); removed += n;
    }
    x.prepare("insert into app_config (key, value, updated_at) values (?, ?, ?) on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at")
      .run(keyOf(klass, no), JSON.stringify({ at: new Date().toISOString(), removed, backup: path.basename(file) }), new Date().toISOString());
  });
  return NextResponse.json({ ok: true, removed, items, backup: path.basename(file) });
}
