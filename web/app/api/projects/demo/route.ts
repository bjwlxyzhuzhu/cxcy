import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const isHttp = (s: string) => /^https?:\/\/[^\s]{3,}$/i.test(s);
const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
type Sq = ReturnType<typeof sqlite>;
const roleOf = (c: Sq, pid: string, uid: string) => (c.prepare("select role from project_members where project_id = ? and user_id = ?").get(pid, uid) as { role: string } | undefined)?.role;
const latest = (c: Sq, pid: string) => c.prepare(
  "select w.id, w.title, w.version, w.url, w.stage, w.status, w.created_at from agent_works w join project_members m on m.user_id = w.user_id where m.project_id = ? and w.status <> 'rejected' order by w.created_at desc limit 1"
).get(pid) as { id: string; title: string; version: string; url: string; stage: string; status: string; created_at: string } | undefined;

/** 本组作品演示链接：组员都能看，只有组长能提交。演示链接就是最新作品版本的链接（可运行地址，或 1 分钟演示视频链接） */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const pid = str(new URL(req.url).searchParams.get("project_id"), 64);
  const c = sqlite();
  const role = roleOf(c, pid, user.id);
  if (!role) return NextResponse.json({ error: "只能查看自己所在项目" }, { status: 403 });
  return NextResponse.json({ work: latest(c, pid) || null, canEdit: role === "owner" });
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const pid = str(b.project_id, 64), url = str(b.url, 500);
  const c = sqlite();
  if (roleOf(c, pid, user.id) !== "owner") return NextResponse.json({ error: "只有组长可以提交作品演示链接" }, { status: 403 });
  if (!isHttp(url)) return NextResponse.json({ error: "链接需以 http:// 或 https:// 开头" }, { status: 400 });
  const w = latest(c, pid);
  if (w && w.url === url) return NextResponse.json({ ok: true, unchanged: true, work: w });
  // 版本链只增不改：链接变了就记一个新版本（V0.1 → V0.2 …），旧版本保留
  const p = c.prepare("select name from projects where id = ?").get(pid) as { name: string } | undefined;
  const m = /^V(\d+)\.(\d+)$/i.exec(w?.version || "");
  const version = w ? (m ? `V${m[1]}.${Number(m[2]) + 1}` : `${w.version}+`) : "V0.1";
  c.prepare("insert into agent_works (user_id, project_id, title, version, url, stage, note) values (?, ?, ?, ?, ?, ?, ?)")
    .run(user.id, pid, w?.title || p?.name || "本组作品", version, url, w?.stage || "develop", "作品演示链接（组长在“我的项目”提交）");
  return NextResponse.json({ ok: true, work: latest(c, pid) });
}
