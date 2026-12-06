import "server-only";
import type { Sqlite } from "@/lib/db";

/**
 * 前 19 次课“线下已完成”补录（迁移 0015）。
 * 组长录入项目说明（项目情景）后，给本组每位成员补上第 1–19 次课的完成标记；之后加入的组员同样补上。
 * 只写“已上过”的标记，不写作答、分数与反思；统计里与真实作答分开。
 */
export const BACKFILL_UPTO = 19;
export const BACKFILL_LABEL = "线下已完成 · 系统补录";

/** 项目已有项目说明时，给它的成员（或指定成员）补录；返回新补的条数 */
export function backfillProject(c: Sqlite, projectId: string, onlyUser?: string): number {
  const p = c.prepare("select scenario from projects where id = ?").get(projectId) as { scenario?: string | null } | undefined;
  if (!p || !String(p.scenario || "").trim()) return 0;
  const users = onlyUser ? [onlyUser]
    : (c.prepare("select user_id from project_members where project_id = ?").all(projectId) as { user_id: string }[]).map((r) => r.user_id);
  const ins = c.prepare("insert or ignore into session_backfills (user_id, session_no, project_id, reason) values (?, ?, ?, ?)");
  let n = 0;
  for (const u of users) for (let s = 1; s <= BACKFILL_UPTO; s++) n += Number(ins.run(u, s, projectId, BACKFILL_LABEL).changes || 0);
  return n;
}

/** 某个学生被补录的课次 */
export function backfilledSessions(c: Sqlite, userId: string): number[] {
  return (c.prepare("select session_no from session_backfills where user_id = ? order by session_no").all(userId) as { session_no: number }[]).map((r) => Number(r.session_no));
}
