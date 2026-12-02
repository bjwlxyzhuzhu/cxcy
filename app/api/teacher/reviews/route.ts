import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope, scopeClassOptions } from "@/lib/classes";
import { reviewQueue, review } from "@/lib/archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 作品与获奖审核队列（教师只看自己班级）。?status=submitted|confirmed|rejected|all；?names=1 显示真实姓名（仅管理端使用） */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  const scope = classScope(c, user.id);
  const url = new URL(req.url);
  const klass = url.searchParams.get("class") || "";
  const items = reviewQueue(c, scope, { status: url.searchParams.get("status") || "submitted", klass, showNames: url.searchParams.get("names") === "1" });
  const pending = reviewQueue(c, scope, { status: "submitted", klass }).length;
  return NextResponse.json({ items, pending, classes: scopeClassOptions(c, scope) });
}

/** 确认 / 退回：{ kind: work|award|milestone, id, decision: confirmed|rejected, note } */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  let b: { kind?: string; id?: string; decision?: string; note?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const kind = b.kind === "work" || b.kind === "award" || b.kind === "milestone" ? b.kind : null;
  const decision = b.decision === "confirmed" || b.decision === "rejected" ? b.decision : null;
  if (!kind || !decision || !b.id) return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  const note = String(b.note || "").trim();
  if (decision === "rejected" && note.length < 2) return NextResponse.json({ error: "退回时请写明原因，学生会看到" }, { status: 400 });
  const ok = review(c, classScope(c, user.id), user.id, kind, b.id, decision, note);
  if (!ok) return NextResponse.json({ error: "记录不存在，或不是你班级的学生" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
