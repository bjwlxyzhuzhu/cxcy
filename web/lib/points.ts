import "server-only";
import type { Sqlite } from "@/lib/db";

/**
 * 作品试用点评 · 贡献值规则（课堂互动激励，与课程成绩、AI 使用积分分开）：
 *   有效点评 = 亲手试用过 + 打了“有用程度”分 + 选了问题类型 + 问题 / 建议不少于 8 个字。
 *   · 点评者：每条有效点评 +2；写了“最打动我的一点”再 +1；每天从点评获得的贡献值最多 12。
 *   · 被点评的作品团队：每收到一条有效点评，团队每位成员 +1；每个作品每人最多 30。
 *   · 作品团队把点评标记为“有用并采纳”并写回应（不少于 8 个字）：点评者 +3，写回应的成员 +2。
 *   · 不能点评自己团队的作品；同一来源同一原因只记一次（流水表唯一约束），改点评不会重复加分。
 *   · 教师隐藏的点评：相关贡献值不再计入（计算时排除），流水保留可追溯。
 */
export const RULES = { given: 2, highlight: 1, dailyGiven: 12, received: 1, receivedCap: 30, adopted: 3, reply: 2, minText: 8 };

export type ReviewRow = { id: string; work_id: string; project_id: string | null; reviewer_id: string; tried: number; rating: number | null; basis: string; question: string; highlight: string; verdict: string; reply: string; hidden: number };

export const qualified = (r: Pick<ReviewRow, "tried" | "rating" | "basis" | "question">) =>
  !!r.tried && !!r.rating && r.basis.trim().length > 0 && r.question.trim().length >= RULES.minText;

const add = (c: Sqlite, userId: string, delta: number, reason: string, ref: string) =>
  Number(c.prepare("insert or ignore into point_ledger (user_id, delta, reason, ref_id) values (?, ?, ?, ?)").run(userId, delta, reason, ref).changes) > 0;

/** 作品团队成员：项目成员；没有项目的个人作品就是提交者本人 */
export function ownersOf(c: Sqlite, workId: string): string[] {
  const w = c.prepare("select user_id, project_id from agent_works where id = ?").get(workId) as { user_id: string; project_id: string | null } | undefined;
  if (!w) return [];
  if (!w.project_id) return [w.user_id];
  const ids = (c.prepare("select user_id from project_members where project_id = ?").all(w.project_id) as { user_id: string }[]).map((x) => x.user_id);
  return ids.length ? ids : [w.user_id];
}

/** 一条点评达到有效标准后发放贡献值（可重复调用，不会重复加分） */
export function awardReview(c: Sqlite, r: ReviewRow): { given: number; received: number } {
  if (r.hidden || !qualified(r)) return { given: 0, received: 0 };
  let given = 0, received = 0;
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // 北京时间
  const todayGiven = Number((c.prepare(`select coalesce(sum(delta),0) n from point_ledger where user_id = ? and reason = 'review_given' and substr(datetime(created_at, '+8 hours'), 1, 10) = ?`).get(r.reviewer_id, today) as { n: number }).n);
  const want = RULES.given + (r.highlight.trim().length >= 4 ? RULES.highlight : 0);
  const room = Math.max(0, RULES.dailyGiven - todayGiven);
  if (room > 0 && add(c, r.reviewer_id, Math.min(want, room), "review_given", r.id)) given = Math.min(want, room);
  for (const u of ownersOf(c, r.work_id)) {
    if (u === r.reviewer_id) continue;
    const got = Number((c.prepare(`select coalesce(sum(l.delta),0) n from point_ledger l join work_reviews v on v.id = l.ref_id where l.user_id = ? and l.reason = 'review_received' and v.work_id = ?`).get(u, r.work_id) as { n: number }).n);
    if (got < RULES.receivedCap && add(c, u, RULES.received, "review_received", r.id)) received += RULES.received;
  }
  return { given, received };
}

/** 作品团队采纳一条点评：点评者 +3，回应者 +2 */
export function awardAdopted(c: Sqlite, r: ReviewRow, replierId: string) {
  if (r.hidden || !qualified(r) || r.verdict !== "adopted" || r.reply.trim().length < RULES.minText) return false;
  add(c, r.reviewer_id, RULES.adopted, "review_adopted", r.id);
  add(c, replierId, RULES.reply, "reply_given", r.id);
  return true;
}

/** 我的贡献值（排除被教师隐藏的点评） */
export function pointsOf(c: Sqlite, userId: string) {
  const rows = c.prepare(
    `select l.reason, coalesce(sum(l.delta),0) n from point_ledger l left join work_reviews v on v.id = l.ref_id
     where l.user_id = ? and coalesce(v.hidden, 0) = 0 group by l.reason`,
  ).all(userId) as { reason: string; n: number }[];
  const by = Object.fromEntries(rows.map((r) => [r.reason, Number(r.n)]));
  const total = rows.reduce((s, r) => s + Number(r.n), 0);
  return { total, given: (by.review_given || 0), received: (by.review_received || 0), adopted: (by.review_adopted || 0) + (by.reply_given || 0) };
}
