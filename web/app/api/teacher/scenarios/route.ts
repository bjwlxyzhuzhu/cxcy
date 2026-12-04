import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { isTeacherSync } from "@/lib/ontology/engine";
import { classScope, scopeClassOptions } from "@/lib/classes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 本体拼图的情景卡：来自本班各组组长组队后写的项目情景（第 N 组 · 题目 · 情景）。
 * 只返回组号、题目、情景、人数，不返回任何学生信息。没写情景的组由前端推荐宝鸡本地情景。
 */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  if (!isTeacherSync(c, user.id)) return NextResponse.json({ error: "仅教师可用" }, { status: 403 });
  const scope = classScope(c, user.id);
  const options = scopeClassOptions(c, scope);
  const pick = new URL(req.url).searchParams.get("class") || options[0] || "";
  if (pick && !scope.all && !scope.classes.includes(pick)) return NextResponse.json({ error: "这不是你的班级" }, { status: 403 });
  const groups = pick
    ? (c.prepare(
        `select p.group_no, p.name, coalesce(p.scenario, '') scenario, (select count(*) from project_members x where x.project_id = p.id) members
         from projects p join project_members m on m.project_id = p.id and m.role = 'owner' join profiles f on f.id = m.user_id
         where f.class = ? and p.group_no between 1 and 8 order by p.group_no`
      ).all(pick) as { group_no: number; name: string; scenario: string; members: number }[])
    : [];
  return NextResponse.json({ class: pick, classes: options, groups });
}
