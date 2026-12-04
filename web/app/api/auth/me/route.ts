import { NextResponse } from "next/server";
import { getUser, getProfile } from "@/lib/auth";
import { sqlite } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 当前登录用户与档案（替代前端的 supabase.auth.getSession / getUser + 查 profiles）；
 *  team：学生所在小组（组号 + 项目名 + 是否团队负责人 + 自己填的分工），没有小组为 null */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ user: null, profile: null, team: null });
  const profile = await getProfile();
  const row = sqlite().prepare(
    `select p.id, p.name, p.group_no, m.role, m.duty from project_members m join projects p on p.id = m.project_id
     where m.user_id = ? order by m.role = 'owner' desc, p.updated_at desc limit 1`
  ).get(user.id) as { id: string; name: string; group_no: number | null; role: string; duty: string | null } | undefined;
  const team = row ? { project_id: row.id, name: row.name, group_no: row.group_no, lead: row.role === "owner", duty: row.role === "owner" ? "组长" : row.duty || "" } : null;
  return NextResponse.json({ user, profile, team });
}
