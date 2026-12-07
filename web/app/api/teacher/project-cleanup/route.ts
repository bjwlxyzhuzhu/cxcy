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
 * 删除选错的项目、释放学生（2026-12-07）。
 * 只能删“没有组号”的项目（学生误点 FDE 项目库“领取”、或建错后没认领组号的）：删掉后，里面的学生不再属于任何项目，
 * 可以重新在“我的项目 → 选择分组与身份”里选组。已认领组号的项目不能在这里删。
 * 删除前把该项目在所有表里的记录整行导出到数据库目录下的 backups/，需要时可据此恢复。
 * 关联表的外键都是 cascade（项目资料随项目删除）或 set null（对局、作品等历史记录保留，只是不再挂在该项目下）。
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  let b: { ids?: string[]; confirm?: boolean };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map((x) => String(x).slice(0, 64)).filter(Boolean))].slice(0, 200);
  if (!ids.length) return NextResponse.json({ error: "没有要删除的项目" }, { status: 400 });
  if (!b.confirm) return NextResponse.json({ error: "请先确认" }, { status: 400 });

  const scope = classScope(c, user.id);
  const ph = ids.map(() => "?").join(",");
  const rows = c.prepare(`select * from projects where id in (${ph})`).all(...ids) as Record<string, unknown>[];
  for (const p of rows) {
    if (p.group_no != null) return NextResponse.json({ error: `「${p.name}」已经认领了第 ${p.group_no} 组，不能在这里删除` }, { status: 409 });
    if (!scope.all) {
      const classes = (c.prepare("select distinct f.class from project_members m join profiles f on f.id = m.user_id where m.project_id = ?").all(String(p.id)) as { class: string | null }[]).map((r) => r.class || "");
      if (!classes.some((k) => scope.classes.includes(k))) return NextResponse.json({ error: `「${p.name}」不在你的班级里` }, { status: 403 });
    }
  }
  if (!rows.length) return NextResponse.json({ error: "项目不存在或已删除" }, { status: 404 });
  const keep = rows.map((r) => String(r.id)), kph = keep.map(() => "?").join(",");

  // 备份：projects 本身 + 所有带 project_id 列的表
  const dump: Record<string, unknown[]> = { projects: rows };
  const tables = (c.prepare("select name from sqlite_master where type = 'table' and name not like 'sqlite_%'").all() as { name: string }[]).map((t) => t.name);
  for (const t of tables) {
    if (t === "projects") continue;
    const cols = (c.prepare(`pragma table_info("${t}")`).all() as { name: string }[]).map((x) => x.name);
    if (!cols.includes("project_id")) continue;
    const got = c.prepare(`select * from "${t}" where project_id in (${kph})`).all(...keep);
    if (got.length) dump[t] = got;
  }
  const members = (dump.project_members || []).length;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(path.dirname(resolveDbPath()), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `project_cleanup_${stamp}.json`);
  fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), by: user.id, rows: dump }), "utf8");

  let removed = 0;
  tx((x) => { removed = Number(x.prepare(`delete from projects where id in (${kph}) and group_no is null`).run(...keep).changes); });
  return NextResponse.json({ ok: true, removed, released: members, backup: path.basename(file) });
}
