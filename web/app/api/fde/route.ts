import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite, type Sqlite } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope } from "@/lib/classes";
import { ontologyGraph, checkup, evalSummary, briefOf, briefForView } from "@/lib/fde";
import { runAction } from "@/lib/ontology";
import { fdeProjectOf } from "@/lib/fde-projects";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isUrl = (s: string) => /^https?:\/\/\S+$/i.test(s);
const isImg = (s: string) => /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 1_400_000;

function access(c: Sqlite, userId: string, projectId: string): "member" | "teacher" | null {
  if (c.prepare("select 1 from project_members where project_id = ? and user_id = ?").get(projectId, userId)) return "member";
  if (!isTeacherSync(c, userId)) return null;
  const s = classScope(c, userId);
  if (s.all) return "teacher";
  const okc = c.prepare(`select 1 from project_members m join profiles pf on pf.id = m.user_id where m.project_id = ? and pf.class in (${s.classes.map(() => "?").join(",")})`).get(projectId, ...s.classes);
  return okc ? "teacher" : null;
}

/** 项目的 FDE 任务书、本体图、作品体检、多元评价（团队成员与本班教师可看） */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const url = new URL(req.url);
  const pid = url.searchParams.get("project_id") || "";
  const c = sqlite();
  const who = access(c, user.id, pid);
  if (!who) return NextResponse.json({ error: "无权查看这个项目" }, { status: 403 });
  const sess = Number(url.searchParams.get("session")) || null;
  return NextResponse.json({ role: who, brief: briefForView(c, pid, true), graph: ontologyGraph(c, pid), checkup: checkup(c, pid), eval: evalSummary(c, pid, sess) });
}

/** 保存任务书 / 标记已交付（团队成员）。验收由产业导师或教师在评价里完成。 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: { action?: string; project_id?: string; client?: string; scene?: string; need?: string; acceptance?: string[]; proof?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const c = sqlite();
  // 领取 FDE 真实项目：新建一个以项目库名称命名的团队项目（领取者为负责人），并预填任务书的需求方、场景与待确认问题
  if (b.action === "claim") {
    const lib = fdeProjectOf(String((b as { key?: string }).key || ""));
    if (!lib) return NextResponse.json({ error: "项目不存在" }, { status: 404 });
    const own = c.prepare("select p.id from projects p join project_members m on m.project_id = p.id where m.user_id = ? and m.role = 'owner' and p.name = ?").get(user.id, lib.name) as { id: string } | undefined;
    if (own) return NextResponse.json({ ok: true, id: own.id, existed: true });
    const id = runAction<{ id: string }>("project.create", { userId: user.id, kind: "human" }, { name: lib.name }).id;
    c.prepare("insert into fde_briefs (project_id, client, scene, need, acceptance, updated_by) values (?, ?, ?, ?, '[]', ?)").run(id, lib.client, lib.scene, lib.need, user.id);
    return NextResponse.json({ ok: true, id });
  }
  const pid = b.project_id || "";
  if (access(c, user.id, pid) !== "member") return NextResponse.json({ error: "只有团队成员可以编辑任务书" }, { status: 403 });
  const now = new Date().toISOString();
  if (b.action === "save") {
    const client = String(b.client || "").trim().slice(0, 80), scene = String(b.scene || "").trim().slice(0, 300), need = String(b.need || "").trim().slice(0, 600);
    const acceptance = (Array.isArray(b.acceptance) ? b.acceptance : []).map((x) => String(x).trim().slice(0, 120)).filter(Boolean).slice(0, 8);
    const proof = String(b.proof || "").trim();
    if (!client || need.length < 5) return NextResponse.json({ error: "请填写需求方和要解决的问题" }, { status: 400 });
    if (proof && !isUrl(proof) && !isImg(proof)) return NextResponse.json({ error: "需求方证明需为图片（1MB 以内）或链接" }, { status: 400 });
    const old = briefOf(c, pid, true);
    if (old?.status === "accepted") return NextResponse.json({ error: "任务书已验收通过，不能再修改" }, { status: 409 });
    c.prepare(`insert into fde_briefs (project_id, client, scene, need, acceptance, proof, updated_by, updated_at) values (?, ?, ?, ?, ?, ?, ?, ?)
      on conflict(project_id) do update set client = excluded.client, scene = excluded.scene, need = excluded.need, acceptance = excluded.acceptance,
      proof = case when excluded.proof <> '' then excluded.proof else fde_briefs.proof end, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
      .run(pid, client, scene, need, JSON.stringify(acceptance), proof, user.id, now);
    return NextResponse.json({ ok: true });
  }
  if (b.action === "deliver") {
    const old = briefOf(c, pid);
    if (!old) return NextResponse.json({ error: "请先填写任务书" }, { status: 400 });
    if (!old.acceptance.length) return NextResponse.json({ error: "请先写验收标准" }, { status: 400 });
    if (old.status === "accepted") return NextResponse.json({ error: "已验收通过" }, { status: 409 });
    c.prepare("update fde_briefs set status = 'delivered', updated_by = ?, updated_at = ? where project_id = ?").run(user.id, now, pid);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
