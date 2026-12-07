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
 * 重新分组（2026-12-07）：清空本班现有的分组关系，让学生自己选组、选身份（组长 / 组员）。
 * 清除：本班项目的组号（projects.group_no）、组员关系（project_members 里 role = 'member' 的行，含组员填的分工）。
 * 保留：所有项目本身、组长（项目负责人）关系、学生录入的全部内容（本体资料、作品链接、课堂作答、对局等）。
 *   原来的组长下次进“我的项目”会看到自己的项目还在，可以带着它重新认领组号；组员重新选组加入即可。
 * 清除前把要改的行整行导出到数据库目录下的 backups/，需要时可据此恢复。不改表结构。
 */

async function guard(req: Request, body?: { class?: string }) {
  const user = await getUser();
  if (!user) return { err: NextResponse.json({ error: "未登录" }, { status: 401 }) };
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return { err: NextResponse.json({ error: "仅教师可用" }, { status: 403 }) };
  const klass = String(body?.class ?? new URL(req.url).searchParams.get("class") ?? "").trim();
  if (!klass) return { err: NextResponse.json({ error: "请选择班级" }, { status: 400 }) };
  const s = classScope(c, user.id);
  if (!s.all && !s.classes.includes(klass)) return { err: NextResponse.json({ error: "只能操作自己的班级" }, { status: 403 }) };
  return { c, user, klass };
}

// 本班的项目：组长（项目负责人）在本班
function scope(c: ReturnType<typeof sqlite>, klass: string) {
  const P = (c.prepare(
    `select p.id, p.name, p.group_no from projects p join project_members m on m.project_id = p.id and m.role = 'owner'
     join profiles f on f.id = m.user_id where f.class = ?`
  ).all(klass) as { id: string; name: string; group_no: number | null }[]);
  const ids = P.map((p) => p.id);
  const inP = ids.map(() => "?").join(",") || "null";
  const members = c.prepare(`select * from project_members where role = 'member' and project_id in (${inP})`).all(...ids) as Record<string, unknown>[];
  return { P, ids, inP, members };
}

/** 预览：本班现有几个组、几位组员 */
export async function GET(req: Request) {
  const g = await guard(req);
  if ("err" in g) return g.err;
  const s = scope(g.c, g.klass);
  return NextResponse.json({
    class: g.klass, projects: s.P.length, grouped: s.P.filter((p) => p.group_no != null).length, members: s.members.length,
    groups: s.P.filter((p) => p.group_no != null).sort((a, b) => Number(a.group_no) - Number(b.group_no)).map((p) => ({ group_no: p.group_no, name: p.name })),
  });
}

/** 执行：备份后清空组号和组员关系 */
export async function POST(req: Request) {
  let b: { class?: string; confirm?: boolean };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const g = await guard(req, b);
  if ("err" in g) return g.err;
  if (!b.confirm) return NextResponse.json({ error: "请先确认" }, { status: 400 });
  const { c, user, klass } = g;
  const s = scope(c, klass);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(path.dirname(resolveDbPath()), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `regroup_${klass.replace(/[\\/:*?"<>|\s]/g, "_")}_${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify({ class: klass, at: new Date().toISOString(), by: user.id, projects: s.P, project_members: s.members }), "utf8");

  let groups = 0, members = 0;
  tx((x) => {
    groups = Number(x.prepare(`update projects set group_no = null where group_no is not null and id in (${s.inP})`).run(...s.ids).changes);
    members = Number(x.prepare(`delete from project_members where role = 'member' and project_id in (${s.inP})`).run(...s.ids).changes);
  });
  return NextResponse.json({ ok: true, groups, members, backup: path.basename(file) });
}
