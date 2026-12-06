import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope } from "@/lib/classes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 产业导师点评链接（教师生成）：导师免登录打开，只能看本班项目与作品、提交点评；可设有效期、随时停用 */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  const rows = c.prepare(`select l.id, l.token, l.class, l.session_no, l.alias, l.org, l.expires_at, l.disabled, l.created_at,
    (select count(*) from external_reviews r where r.link_id = l.id) reviews from mentor_links l where l.teacher_id = ? order by l.created_at desc limit 50`).all(user.id);
  return NextResponse.json({ items: rows });
}

export async function POST(req: Request) {
  // 导师链接已停用（导师到现场点评，由组长记录），不再生成新链接；仍允许停用旧链接
  try { const b = await req.clone().json(); if (b?.action === "create") return NextResponse.json({ error: "导师点评链接已停用" }, { status: 410 }); } catch { /* 交给下面处理 */ }
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  let b: { action?: string; id?: string; class?: string; session_no?: number; alias?: string; org?: string; hours?: number };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  if (b.action === "create") {
    const klass = String(b.class || "").trim();
    const scope = classScope(c, user.id);
    if (!klass || (!scope.all && !scope.classes.includes(klass))) return NextResponse.json({ error: "请选择你的班级" }, { status: 400 });
    const hours = Math.min(24 * 14, Math.max(1, Math.round(Number(b.hours) || 6)));
    const token = randomBytes(24).toString("base64url");
    const r = c.prepare("insert into mentor_links (token, teacher_id, class, session_no, alias, org, expires_at) values (?, ?, ?, ?, ?, ?, ?) returning id")
      .get(token, user.id, klass, Math.min(22, Math.max(1, Math.round(Number(b.session_no) || 20))), String(b.alias || "产业导师").trim().slice(0, 20) || "产业导师", String(b.org || "").trim().slice(0, 80), new Date(Date.now() + hours * 3600_000).toISOString()) as { id: string };
    return NextResponse.json({ ok: true, id: r.id, token });
  }
  if (b.action === "disable") {
    const n = c.prepare("update mentor_links set disabled = 1 where id = ? and teacher_id = ?").run(b.id || "", user.id).changes;
    return n ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "链接不存在" }, { status: 404 });
  }
  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
