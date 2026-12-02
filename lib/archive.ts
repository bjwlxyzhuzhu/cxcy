import "server-only";
import type { Sqlite } from "@/lib/db";
import { computeProgress } from "@/lib/ontology/progress";
import { STAGES, EVIDENCE_TEST, type StageKey } from "@/lib/curriculum";
import type { ClassScope } from "@/lib/classes";

/**
 * 长期成长档案：生命线 9 阶段 + 作品库 + 参赛获奖 + 证据意识前后测。
 * 阶段状态全部由数据库记录判定，不能手动勾选：
 *   - 原项目 8 步（赛道画像 … 项目档案）作为底层自动判定依据；
 *   - 作品链接、部署确认、应用记录、参赛获奖由教师确认后才算完成。
 * 档案挂在学生账号上，不随课程结束而关闭。
 */

export type StageStatus = "done" | "doing" | "todo";
export type StageState = { no: number; key: StageKey; label: string; status: StageStatus; at: string | null; basis: string };

const one = (c: Sqlite, sql: string, ...p: unknown[]) => Number((c.prepare(sql).get(...p) as { n: number } | undefined)?.n || 0);
const first = (c: Sqlite, sql: string, ...p: unknown[]) => ((c.prepare(sql).get(...p) as { at: string | null } | undefined)?.at || null);

/** 学生所在的第一个项目（与成长报告口径一致） */
export function projectOf(c: Sqlite, userId: string): { id: string; name: string } | null {
  return (c.prepare("select p.id, p.name from project_members m join projects p on p.id = m.project_id where m.user_id = ? order by m.joined_at limit 1").get(userId) as { id: string; name: string } | undefined) || null;
}

export function computeLifecycle(c: Sqlite, userId: string, asOf?: string): StageState[] {
  const until = asOf || "9999";
  const pm = projectOf(c, userId);
  const prog = pm ? computeProgress(c, pm.id) : null;
  const step = (n: number) => prog?.steps[n - 1]?.status || "todo";
  const certAt = (t: string, offset = 0) => pm ? first(c, `select certified_at at from ${t} where project_id = ? and status in ('certified','confirmed') and certified_at is not null and certified_at <= ? order by certified_at limit 1 offset ${offset}`, pm.id, until) : null;
  const ms = (stage: StageKey, status: string) => first(c, `select ${status === "confirmed" ? "reviewed_at" : "created_at"} at from lifecycle_milestones where user_id = ? and stage = ? and status = ? and ${status === "confirmed" ? "reviewed_at" : "created_at"} <= ? order by 1 limit 1`, userId, stage, status, until);
  const later = (a: string | null, b: string | null) => (a && b ? (a > b ? a : b) : null);
  const earliest = (...xs: (string | null)[]) => xs.filter(Boolean).sort()[0] || null;

  const dirAns = first(c, "select created_at at from session_answers where user_id = ? and item_key = 'direction' and created_at <= ? order by created_at limit 1", userId, until);
  const anyAns = one(c, "select count(*) n from session_answers where user_id = ? and session_no <= 2 and created_at <= ?", userId, until);
  const workAt = first(c, "select created_at at from agent_works where user_id = ? and url <> '' and status <> 'rejected' and created_at <= ? order by created_at limit 1", userId, until);
  const deployedAt = first(c, "select reviewed_at at from agent_works where user_id = ? and status = 'confirmed' and stage in ('deployed','in_use') and reviewed_at <= ? order by reviewed_at limit 1", userId, until);
  const deployPending = one(c, "select count(*) n from agent_works where user_id = ? and status = 'submitted' and stage in ('deployed','in_use') and created_at <= ?", userId, until);
  const awardAt = first(c, "select reviewed_at at from awards where user_id = ? and status = 'confirmed' and reviewed_at <= ? order by reviewed_at limit 1", userId, until);
  const awardPending = one(c, "select count(*) n from awards where user_id = ? and status = 'submitted' and created_at <= ?", userId, until);

  // 历史时间点只按“已发生的记录”判定；asOf 为空时与当前进度一致
  const histStep = (at: string | null) => !!at;
  const s5 = later(certAt("test_reports"), certAt("evidence_items"));
  const rows: Record<StageKey, { done: string | null; doing: boolean; basis: string }> = {
    direction: { done: earliest(dirAns, ms("direction", "confirmed")), doing: anyAns > 0 || !!ms("direction", "submitted"), basis: "方向选择 / 方向卡" },
    topic: { done: earliest(certAt("track_profiles"), ms("topic", "confirmed")), doing: step(1) === "doing" || !!ms("topic", "submitted"), basis: "赛道画像（项目第 1 步）" },
    research: { done: earliest(certAt("hmw_questions"), ms("research", "confirmed")), doing: step(2) === "doing" || one(c, "select count(*) n from evidence_items where project_id = ? and status <> 'rejected'", pm?.id || "") > 0, basis: "HMW 问题（项目第 2 步）" },
    design: { done: earliest(certAt("task_briefs"), ms("design", "confirmed")), doing: step(3) === "doing" || !!ms("design", "submitted"), basis: "产品任务书（项目第 3 步）" },
    develop: { done: earliest(workAt, certAt("product_versions")), doing: step(4) === "doing", basis: "作品版本链接 / V0.1" },
    deploy: { done: deployedAt, doing: deployPending > 0, basis: "教师确认作品已部署" },
    apply: { done: earliest(s5, ms("apply", "confirmed")), doing: step(5) === "doing" || !!ms("apply", "submitted"), basis: "测试报告与证据 / 应用记录" },
    evaluate: { done: earliest(certAt("product_versions", 1), ms("evaluate", "confirmed")), doing: step(6) === "doing" || !!ms("evaluate", "submitted"), basis: "V0.2 迭代决策 / 评审迭代记录" },
    compete: { done: awardAt, doing: awardPending > 0, basis: "教师审核的参赛 / 获奖记录" },
  };
  return STAGES.map((s) => {
    const r = rows[s.key];
    const done = histStep(r.done);
    return { no: s.no, key: s.key, label: s.label, status: done ? "done" : r.doing ? "doing" : "todo", at: r.done, basis: r.basis };
  });
}

export type Work = { id: string; title: string; version: string; url: string; stage: string; note: string; screenshot: string; status: string; review_note: string; reviewed_at: string | null; created_at: string; project_id: string | null };
export type Award = { id: string; kind: string; contest: string; level: string; rank: string; award_date: string; proof: string; note: string; status: string; review_note: string; reviewed_at: string | null; created_at: string };
export type Milestone = { id: string; stage: string; title: string; note: string; proof_url: string; metrics: Record<string, unknown>; status: string; review_note: string; reviewed_at: string | null; created_at: string };

export function listWorks(c: Sqlite, userId: string): Work[] {
  return c.prepare("select id, title, version, url, stage, note, screenshot, status, review_note, reviewed_at, created_at, project_id from agent_works where user_id = ? order by created_at desc").all(userId) as Work[];
}
export function listAwards(c: Sqlite, userId: string): Award[] {
  return c.prepare("select id, kind, contest, level, rank, award_date, proof, note, status, review_note, reviewed_at, created_at from awards where user_id = ? order by created_at desc").all(userId) as Award[];
}
export function listMilestones(c: Sqlite, userId: string): Milestone[] {
  return (c.prepare("select id, stage, title, note, proof_url, metrics, status, review_note, reviewed_at, created_at from lifecycle_milestones where user_id = ? order by created_at desc").all(userId) as (Omit<Milestone, "metrics"> & { metrics: unknown })[])
    .map((m) => ({ ...m, metrics: (typeof m.metrics === "string" ? safeJson(m.metrics) : m.metrics) as Record<string, unknown> || {} }));
}
const safeJson = (s: string) => { try { return JSON.parse(s); } catch { return {}; } };

/** 证据意识前后测成绩（百分制，未作答为 null） */
export function evidenceTests(c: Sqlite, userId: string) {
  const get = (key: string) => {
    const r = c.prepare("select score, created_at from session_answers where user_id = ? and item_key = ? order by created_at limit 1").get(userId, key) as { score: number | null; created_at: string } | undefined;
    return r && r.score != null ? { score: Math.round(Number(r.score) * 10) / 10, at: r.created_at } : null;
  };
  return { pre: get("pre_test"), post: get("post_test"), items: EVIDENCE_TEST.length };
}

/** 客观题判分：answers 为各题所选下标，返回百分制分数 */
export function gradeEvidenceTest(answers: unknown): { score: number; correct: number; picks: number[] } | null {
  if (!Array.isArray(answers) || answers.length !== EVIDENCE_TEST.length) return null;
  const picks = answers.map((a) => Math.round(Number(a)));
  if (picks.some((p, i) => !Number.isFinite(p) || p < 0 || p >= EVIDENCE_TEST[i].options.length)) return null;
  const correct = picks.filter((p, i) => p === EVIDENCE_TEST[i].answer).length;
  return { score: Math.round((correct / EVIDENCE_TEST.length) * 1000) / 10, correct, picks };
}

/** 档案汇总（成长报告与荣誉馆用） */
export function archiveSummary(c: Sqlite, userId: string, asOf?: string) {
  const stages = computeLifecycle(c, userId, asOf);
  const until = asOf || "9999";
  return {
    stages,
    reached: stages.filter((s) => s.status === "done").length,
    works: one(c, "select count(distinct title) n from agent_works where user_id = ? and status <> 'rejected' and created_at <= ?", userId, until),
    versions: one(c, "select count(*) n from agent_works where user_id = ? and status <> 'rejected' and created_at <= ?", userId, until),
    deployed: one(c, "select count(distinct title) n from agent_works where user_id = ? and status = 'confirmed' and stage in ('deployed','in_use') and reviewed_at <= ?", userId, until),
    entries: one(c, "select count(*) n from awards where user_id = ? and status = 'confirmed' and kind = 'entry' and reviewed_at <= ?", userId, until),
    awards: one(c, "select count(*) n from awards where user_id = ? and status = 'confirmed' and kind = 'award' and reviewed_at <= ?", userId, until),
    tests: evidenceTests(c, userId),
  };
}

// ───────────── 教师审核 ─────────────

export type ReviewItem = { kind: "work" | "award" | "milestone"; id: string; user_id: string; account: string; name: string; class: string; title: string; detail: string; url: string; image: string; status: string; created_at: string };

/** 待审核 / 最近审核的作品、获奖、里程碑；按教师班级范围过滤。showNames 为假时不返回姓名（教师端投屏安全）。 */
export function reviewQueue(c: Sqlite, scope: ClassScope, opts: { status?: string; klass?: string; showNames?: boolean } = {}): ReviewItem[] {
  const status = opts.status === "all" ? null : opts.status || "submitted";
  const classes = opts.klass ? (scope.all || scope.classes.includes(opts.klass) ? [opts.klass] : ["\u0000"]) : scope.all ? [] : scope.classes;
  const where: string[] = [];
  const params: unknown[] = [];
  if (status) { where.push("x.status = ?"); params.push(status); }
  if (classes.length) { where.push(`p.class in (${classes.map(() => "?").join(",")})`); params.push(...classes); }
  const w = where.length ? `where ${where.join(" and ")}` : "";
  const join = "join users u on u.id = x.user_id join profiles p on p.id = x.user_id";
  const rows: ReviewItem[] = [];
  const add = (kind: ReviewItem["kind"], sql: string) => {
    for (const r of c.prepare(`${sql} ${join} ${w} order by x.created_at desc limit 200`).all(...params) as Record<string, string>[]) {
      rows.push({ kind, id: r.id, user_id: r.user_id, account: r.account, name: opts.showNames ? r.name || "" : "", class: r.class || "", title: r.title, detail: r.detail, url: r.url || "", image: r.image || "", status: r.status, created_at: r.created_at });
    }
  };
  add("work", "select x.id, x.user_id, u.account, p.name, p.class, x.title || ' ' || x.version title, x.stage || '|' || x.note detail, x.url, x.screenshot image, x.status, x.created_at from agent_works x");
  add("award", "select x.id, x.user_id, u.account, p.name, p.class, x.contest title, x.kind || '|' || x.level || '|' || x.rank || '|' || x.award_date || '|' || x.note detail, case when x.proof like 'http%' then x.proof else '' end url, case when x.proof like 'data:image/%' then x.proof else '' end image, x.status, x.created_at from awards x");
  add("milestone", "select x.id, x.user_id, u.account, p.name, p.class, x.stage || '|' || x.title title, x.note detail, x.proof_url url, '' image, x.status, x.created_at from lifecycle_milestones x");
  return rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

const TABLE = { work: "agent_works", award: "awards", milestone: "lifecycle_milestones" } as const;

/** 教师确认 / 退回。只能审核自己班级的学生；返回 false 表示无权或不存在。 */
export function review(c: Sqlite, scope: ClassScope, reviewerId: string, kind: keyof typeof TABLE, id: string, decision: "confirmed" | "rejected", note: string): boolean {
  const t = TABLE[kind];
  if (!t) return false;
  const row = c.prepare(`select x.user_id, p.class from ${t} x join profiles p on p.id = x.user_id where x.id = ?`).get(id) as { user_id: string; class: string | null } | undefined;
  if (!row) return false;
  if (!scope.all && !scope.classes.includes(row.class || "")) return false;
  if (row.user_id === reviewerId) return false;
  c.prepare(`update ${t} set status = ?, reviewer_id = ?, review_note = ?, reviewed_at = ? where id = ?`).run(decision, reviewerId, note.slice(0, 300), new Date().toISOString(), id);
  return true;
}
