import "server-only";
import type { Sqlite } from "@/lib/db";
import { OBJECT_TYPES } from "@/lib/ontology/schema";
import { qualified, type ReviewRow } from "@/lib/points";

/**
 * “本体驱动 · FDE 真实项目 · 师生机协同”教学模式的数据层：
 *   · 项目本体图：把项目里的对象（赛道画像、HMW、任务书、版本、证据、测试报告、决策）与它们之间的关系画出来；
 *   · 作品综合体检：6 个维度的“完成度指数”，全部由数据库记录按固定规则计算，不是成绩、不调用模型；
 *   · 多元评价汇总：自评（反思、AI 使用申报）、同伴（作品点评）、教师、产业导师、平台（体检）五方；
 *   · FDE 任务书与产业导师点评链接。
 */

const CHAIN = ["track_profile", "hmw", "task_brief", "product_version", "evidence", "test_report", "decision"];
const TYPES = OBJECT_TYPES.filter((t) => CHAIN.includes(t.key));
const ok = "status in ('certified','confirmed')";
const one = (c: Sqlite, sql: string, ...p: unknown[]) => Number((c.prepare(sql).get(...p) as { n: number } | undefined)?.n || 0);

export type GraphNode = { id: string; type: string; label: string; title: string; status: string; origin: string };
export type Graph = { types: { key: string; label: string; step?: number }[]; nodes: GraphNode[]; edges: { from: string; to: string; kind: string }[] };

/** 项目本体图（每类最多 8 个对象；被驳回的不画） */
export function ontologyGraph(c: Sqlite, projectId: string): Graph {
  const nodes: GraphNode[] = [];
  for (const t of TYPES) {
    const rows = c.prepare(`select id, ${t.titleField} title, status, origin from ${t.table} where project_id = ? and status <> 'rejected' order by created_at limit 8`).all(projectId) as { id: string; title: string; status: string; origin: string }[];
    for (const r of rows) nodes.push({ id: r.id, type: t.key, label: t.label, title: String(r.title || "").slice(0, 40), status: r.status, origin: r.origin });
  }
  const ids = new Set(nodes.map((n) => n.id));
  const edges = (c.prepare("select link_type kind, src_id, dst_id from onto_links where project_id = ?").all(projectId) as { kind: string; src_id: string; dst_id: string }[])
    .filter((e) => ids.has(e.src_id) && ids.has(e.dst_id)).map((e) => ({ from: e.src_id, to: e.dst_id, kind: e.kind }));
  return { types: TYPES.map((t) => ({ key: t.key, label: t.label, step: t.step })), nodes, edges };
}

export type Dim = { key: string; label: string; score: number | null; basis: string };
/** 作品综合体检：6 维完成度指数（0–100，无数据为 null）+ 风险提示 */
export function checkup(c: Sqlite, projectId: string) {
  const certTypes = TYPES.filter((t) => one(c, `select count(*) n from ${t.table} where project_id = ? and ${ok}`, projectId) > 0).length;
  const ev = one(c, `select count(*) n from evidence_items where project_id = ? and ${ok} and trim(quote) <> ''`, projectId);
  const dec = one(c, `select count(*) n from decisions where project_id = ? and ${ok}`, projectId);
  const decCited = one(c, `select count(*) n from decisions d where d.project_id = ? and d.${ok} and exists (select 1 from onto_links l where l.link_type = 'cites' and l.src_type = 'decision' and l.src_id = d.id)`, projectId);
  const works = c.prepare("select id, stage, status from agent_works where project_id = ? and status <> 'rejected'").all(projectId) as { id: string; stage: string; status: string }[];
  const deployed = works.some((w) => w.status === "confirmed" && (w.stage === "deployed" || w.stage === "in_use"));
  const pdcaDone = one(c, "select count(*) n from pdca_rounds where project_id = ? and phase = 'done'", projectId);
  const reviews = (c.prepare("select * from work_reviews where project_id = ? and hidden = 0").all(projectId) as ReviewRow[]);
  const q = reviews.filter(qualified);
  const avg = q.length ? q.reduce((s, r) => s + Number(r.rating), 0) / q.length : null;
  const adopted = q.filter((r) => r.verdict === "adopted").length;
  const brief = briefForView(c, projectId);
  const acc = brief?.acceptance || [];

  const dims: Dim[] = [
    { key: "ontology", label: "本体完整度", score: Math.round((certTypes / TYPES.length) * 100), basis: `已认证 ${certTypes} / ${TYPES.length} 类对象` },
    { key: "evidence", label: "证据强度", score: Math.min(100, Math.min(60, ev * 12) + (dec ? Math.round((decCited / dec) * 40) : 0)), basis: `带原话的证据 ${ev} 条；决策 ${dec} 条，其中挂证据 ${decCited} 条` },
    { key: "users", label: "用户试用评价", score: avg === null ? null : Math.round((avg / 5) * 100), basis: q.length ? `${q.length} 条有效点评，平均有用程度 ${Math.round((avg || 0) * 10) / 10} / 5，亲手试用 ${reviews.filter((r) => r.tried).length} 人` : "还没有有效点评" },
    { key: "iterate", label: "迭代速度", score: Math.min(100, works.length * 20 + pdcaDone * 10), basis: `作品版本 ${works.length} 个，完成 PDCA ${pdcaDone} 轮` },
    { key: "delivery", label: "部署与交付", score: (deployed ? 50 : 0) + (brief?.status === "accepted" ? 50 : brief?.status === "delivered" ? 25 : 0), basis: `${deployed ? "教师已确认部署" : "未确认部署"}；任务书${brief ? { draft: "未交付", delivered: "已交付待验收", accepted: "已验收通过", revise: "验收需修改" }[brief.status] || "" : "未填写"}` },
    { key: "adopt", label: "采纳改进", score: q.length ? Math.round((adopted / q.length) * 100) : null, basis: q.length ? `采纳 ${adopted} / ${q.length} 条有效点评` : "还没有可采纳的点评" },
  ];
  const warnings: string[] = [];
  if (!brief) warnings.push("还没有提交产品任务书（目标、功能清单、验证指标）");
  else if (!acc.length) warnings.push("任务书缺少验证指标（验收标准）");
  const ethic = reviews.filter((r) => r.basis === "隐私与伦理").length;
  if (ethic) warnings.push(`${ethic} 位同学提出了隐私与伦理方面的问题`);
  const missing = one(c, "select count(*) n from evidence_items where project_id = ? and status = 'draft' and json_extract(source, '$.quote_removed') = 1", projectId);
  if (missing) warnings.push(`${missing} 条 AI 草稿里的原话在资料中找不到`);
  if (dec > decCited) warnings.push(`${dec - decCited} 条决策没有挂证据`);
  return { dims, warnings, note: "完成度指数由平台记录按固定规则计算，用于诊断，不是成绩" };
}

/** 多元评价汇总：自评 / 同伴 / 教师 / 产业导师 / 平台 */
export function evalSummary(c: Sqlite, projectId: string, sessionNo: number | null) {
  const members = (c.prepare("select user_id from project_members where project_id = ?").all(projectId) as { user_id: string }[]).map((m) => m.user_id);
  const IN = members.length ? members.map(() => "?").join(",") : "''";
  const sessCond = sessionNo ? "and session_no = ?" : "";
  const sp = sessionNo ? [sessionNo] : [];
  const reflections = members.length ? (c.prepare(`select answer from session_answers where item_key = 'reflect' and user_id in (${IN}) ${sessCond} order by created_at desc limit 6`).all(...members, ...sp) as { answer: string }[]).map((r) => { try { return String(JSON.parse(r.answer).text || ""); } catch { return ""; } }).filter(Boolean) : [];
  const declares = members.length ? one(c, `select count(*) n from session_answers where item_key = 'ai_declare' and user_id in (${IN}) ${sessCond}`, ...members, ...sp) : 0;
  const reviews = (c.prepare("select * from work_reviews where project_id = ? and hidden = 0").all(projectId) as ReviewRow[]).filter(qualified);
  const ext = c.prepare("select kind, alias, strengths, issues, suggestion, acceptance, created_at from external_reviews where project_id = ? order by created_at").all(projectId) as { kind: string; alias: string; strengths: string; issues: string; suggestion: string; acceptance: string; created_at: string }[];
  return {
    self: { members: members.length, reflections, declares },
    peer: { count: reviews.length, avg: reviews.length ? Math.round((reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length) * 10) / 10 : null, highlights: reviews.map((r) => r.highlight).filter(Boolean).slice(0, 4), issues: reviews.map((r) => r.basis).filter(Boolean) },
    teacher: ext.filter((x) => x.kind === "teacher"),
    mentor: ext.filter((x) => x.kind === "mentor"),
    machine: checkup(c, projectId),
  };
}

export type Brief = { project_id: string; client: string; scene: string; need: string; acceptance: string[]; proof: string; status: string; review_note: string; reviewed_by: string; reviewed_at: string | null };
export function briefOf(c: Sqlite, projectId: string, withProof = false): Brief | null {
  const r = c.prepare("select * from fde_briefs where project_id = ?").get(projectId) as Record<string, string> | undefined;
  if (!r) return null;
  let acc: string[] = []; try { acc = JSON.parse(String(r.acceptance)); } catch { acc = []; }
  return { project_id: r.project_id, client: r.client, scene: r.scene, need: r.need, acceptance: acc, proof: withProof ? r.proof : "", status: r.status, review_note: r.review_note, reviewed_by: r.reviewed_by, reviewed_at: r.reviewed_at || null };
}

/** 导师链接：有效（未停用、未过期）才返回 */
export function mentorLink(c: Sqlite, token: string) {
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(token)) return null;
  const l = c.prepare("select * from mentor_links where token = ?").get(token) as { id: string; teacher_id: string; class: string; session_no: number; alias: string; expires_at: string; disabled: number } | undefined;
  if (!l || l.disabled || l.expires_at < new Date().toISOString()) return null;
  return l;
}

/** 班级里的项目（只给项目名与作品，不给学生姓名） */
export function classProjects(c: Sqlite, klass: string) {
  const ps = c.prepare(
    `select p.id, p.name, (select count(*) from project_members m where m.project_id = p.id) members from projects p
     where exists (select 1 from project_members m join profiles pf on pf.id = m.user_id where m.project_id = p.id and pf.class = ?) order by p.created_at`,
  ).all(klass) as { id: string; name: string; members: number }[];
  const wq = c.prepare("select title, version, url, stage, status, note from agent_works where project_id = ? and status <> 'rejected' order by created_at desc limit 1");
  return ps.map((p) => ({ ...p, members: Number(p.members), work: (wq.get(p.id) as Record<string, string> | undefined) || null }));
}

/** 外部评价写入；带验收意见时同步更新任务书状态 */
export function addExternalReview(c: Sqlite, r: { project_id: string; session_no: number | null; kind: "mentor" | "teacher"; link_id?: string | null; author_id?: string | null; alias: string; strengths: string; issues: string; suggestion: string; acceptance: "none" | "pass" | "revise" }) {
  const row = c.prepare(`insert into external_reviews (project_id, session_no, kind, link_id, author_id, alias, strengths, issues, suggestion, acceptance) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) returning id`)
    .get(r.project_id, r.session_no, r.kind, r.link_id || null, r.author_id || null, r.alias.slice(0, 30), r.strengths.slice(0, 800), r.issues.slice(0, 800), r.suggestion.slice(0, 800), r.acceptance) as { id: string };
  if (r.acceptance !== "none" && c.prepare("select 1 from fde_briefs where project_id = ?").get(r.project_id)) {
    c.prepare("update fde_briefs set status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ? where project_id = ?")
      .run(r.acceptance === "pass" ? "accepted" : "revise", (r.issues || r.suggestion).slice(0, 400), r.alias.slice(0, 30), new Date().toISOString(), r.project_id);
  }
  return row.id;
}

/** 学生在项目本体里提交的产品任务书（提交即认证）。没有单独填 FDE 任务书时，导师页、大屏、体检都看这一份 */
export function ontoBrief(c: Sqlite, projectId: string): Brief | null {
  const r = c.prepare("select * from task_briefs where project_id = ? and status in ('certified','confirmed') order by coalesce(certified_at, created_at) desc limit 1").get(projectId) as Record<string, string> | undefined;
  if (!r) return null;
  const list = (v: unknown) => { try { const a = JSON.parse(String(v ?? "[]")); return Array.isArray(a) ? a.map(String).filter((x) => x.trim()) : []; } catch { return String(v || "").split(/\n/).map((x) => x.trim()).filter(Boolean); } };
  const acc = list(r.metrics);
  const ok = acc.length > 0 && String(r.goal || "").trim().length > 0;
  return {
    project_id: projectId, client: "", scene: String(r.title || ""), need: [String(r.goal || ""), ...list(r.features).map((f) => "· " + f)].filter(Boolean).join("\n"),
    acceptance: acc, proof: "", status: r.status === "confirmed" ? "accepted" : "delivered",
    review_note: ok ? `通过：目标已写明，验证指标 ${acc.length} 条（来自产品任务书，已备案），待导师复核` : "需补充：产品任务书缺少目标或验证指标",
    reviewed_by: "AI 预验收", reviewed_at: r.certified_at || null,
  };
}
/** 展示用：优先 FDE 任务书，没有则用本体产品任务书 */
export function briefForView(c: Sqlite, projectId: string, withProof = false): Brief | null {
  const b = briefOf(c, projectId, withProof);
  return b && (b.acceptance.length || b.status !== "draft") ? b : ontoBrief(c, projectId) || b;
}
