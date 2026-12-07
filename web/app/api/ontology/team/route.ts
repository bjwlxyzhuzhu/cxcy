import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { projectRole, isTeacherSync } from "@/lib/ontology/engine";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 小组名单（组长挑组员用）。挑人时只用学号；组员填好分工后显示“张*”（只露姓）+ 分工，不再显示学号。
 *   taken：本班已被占用的组号（组号、项目名、人数、组长只露姓），学生选组、选身份时用
 *   members：本项目成员 { label: 学号或“张*”, account（仅组长/教师/本人可见）, role, duty, me }
 *   free：同班还没加入任何项目的同学学号（仅组长或教师可见）
 */
/** 姓名脱敏：只露姓，如“张*”；没有姓名时退回学号 */
function maskName(name: string | null, account: string) {
  const n = (name || "").trim();
  return n ? `${[...n][0]}*` : account;
}

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  const pid = new URL(req.url).searchParams.get("project_id") || "";
  const teacher = isTeacherSync(c, user.id);

  // 以“项目组长所在班级”为准；没有项目时用自己的班级
  const ownerClass = pid
    ? (c.prepare("select f.class from project_members m join profiles f on f.id = m.user_id where m.project_id = ? and m.role = 'owner' limit 1").get(pid) as { class?: string | null } | undefined)?.class
    : (c.prepare("select class from profiles where id = ?").get(user.id) as { class?: string | null } | undefined)?.class;
  const klass = ownerClass || "";
  // 本班各组：组号、题目、人数、组长（只露姓，如“张*”），学生选组、选身份时用
  const taken = klass
    ? (c.prepare(
        `select p.group_no, p.name, (select count(*) from project_members x where x.project_id = p.id) members, f.name lead_name, u.account lead_account
         from projects p join project_members m on m.project_id = p.id and m.role = 'owner'
         join users u on u.id = m.user_id left join profiles f on f.id = m.user_id
         where p.group_no is not null and coalesce(f.class, '') = ? order by p.group_no`
      ).all(klass) as { group_no: number; name: string; members: number; lead_name: string | null; lead_account: string }[])
        .map((r) => ({ group_no: r.group_no, name: r.name, members: Number(r.members), lead: maskName(r.lead_name, r.lead_account) }))
    : [];
  if (!pid) return NextResponse.json({ taken, members: [], free: [] });

  const role = projectRole(c, user.id, pid);
  if (!role && !teacher) return NextResponse.json({ error: "无权查看该项目" }, { status: 403 });
  const rows = c.prepare(
    `select u.id, u.account, m.role, m.duty, f.name from project_members m join users u on u.id = m.user_id left join profiles f on f.id = m.user_id
     where m.project_id = ? order by m.role = 'owner' desc, m.joined_at`
  ).all(pid) as { id: string; account: string; role: string; duty: string | null; name: string | null }[];
  const canSeeNo = role === "owner" || teacher;
  const members = rows.map((r) => {
    const filled = r.role === "owner" || !!r.duty;
    return {
      label: filled ? maskName(r.name, r.account) : r.account,
      account: canSeeNo || r.id === user.id ? r.account : "",
      role: r.role,
      duty: r.role === "owner" ? "组长" : r.duty || "",
      me: r.id === user.id,
    };
  });
  const scenario = ((c.prepare("select scenario from projects where id = ?").get(pid) as { scenario?: string | null } | undefined)?.scenario) || "";
  let free: string[] = [];
  if ((role === "owner" || teacher) && klass) {
    free = (c.prepare(
      `select u.account from profiles f join users u on u.id = f.id
       where f.class = ? and coalesce(f.role, 'student') = 'student' and not exists (select 1 from project_members x where x.user_id = f.id)
       order by u.account`
    ).all(klass) as { account: string }[]).map((r) => r.account);
  }
  return NextResponse.json({ taken, members, free, scenario });
}
