import "server-only";
import type { Sqlite } from "@/lib/db";
import { computeLifecycle } from "@/lib/archive";
import { computeAbilities } from "@/lib/ontology/abilities";
import { listCourses, cnDate } from "@/lib/growth";
import { SESSIONS } from "@/lib/curriculum";
import { PROFILE_ITEMS } from "@/lib/session-extra";

/**
 * 八项成果数据（重构方案第九节）：全部由数据库真实记录聚合，只统计、不出结论，不含学生个人信息。
 *   1 证据意识前测→后测   2 五力增值   3 生命线完成度   4 作品迭代
 *   5 假设修正与验证     6 人机协同   7 参与率        8 长期成果（参赛获奖，均经教师确认）
 */
export function computeOutcomes(c: Sqlite, ids: string[], pids: string[]) {
  const IN = ids.length ? ids.map(() => "?").join(",") : "''";
  const PIN = pids.length ? pids.map(() => "?").join(",") : "''";
  const one = (sql: string, ...p: unknown[]) => Number((c.prepare(sql).get(...p) as { n: number } | undefined)?.n || 0);
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);

  // 1 证据意识：第 1 次课前测、第 22 次课后测，只统计两次都做了的学生（配对）；另统计各课次课堂小测
  const score = (key: string) => Object.fromEntries((ids.length ? c.prepare(`select user_id, score from session_answers where item_key = ? and user_id in (${IN})`).all(key, ...ids) : []).map((r) => [String((r as { user_id: string }).user_id), Number((r as { score: number }).score)]));
  const pre = score("pre_test"), post = score("post_test");
  const paired = Object.keys(pre).filter((u) => u in post);
  const quiz = (ids.length ? c.prepare(`select user_id, session_no, item_key, score from session_answers where item_key in ('quiz_pre','quiz_post') and user_id in (${IN})`).all(...ids) : []) as { user_id: string; session_no: number; item_key: string; score: number }[];
  const qpairs: [number, number][] = [];
  const qmap = new Map<string, { pre?: number; post?: number }>();
  for (const q of quiz) { const k = `${q.user_id}|${q.session_no}`; const v = qmap.get(k) || {}; if (q.item_key === "quiz_pre") v.pre = Number(q.score); else v.post = Number(q.score); qmap.set(k, v); }
  for (const v of qmap.values()) if (v.pre != null && v.post != null) qpairs.push([v.pre, v.post]);

  // 2 五力增值：基线 = 最早一门课开课后第 14 天（没有设置课程时取 16 周前 + 14 天）
  const courses = listCourses(c);
  const startMs = courses.length ? Math.min(...courses.map((x) => Date.parse(cnDate(x.start_date)))) : Date.now() - 16 * 7 * 86400_000;
  const baseline = new Date(Math.min(startMs + 14 * 86400_000, Date.now())).toISOString();
  const ab: Record<string, { label: string; base: number; now: number }> = {};
  for (const pid of pids) {
    const b = computeAbilities(c, pid, baseline), n = computeAbilities(c, pid);
    n.forEach((a, i) => { const x = (ab[a.key] ||= { label: a.label, base: 0, now: 0 }); x.base += b[i]?.count || 0; x.now += a.count; });
  }
  const abilities = Object.entries(ab).map(([key, v]) => ({ key, label: v.label, base: pids.length ? Math.round((v.base / pids.length) * 10) / 10 : 0, now: pids.length ? Math.round((v.now / pids.length) * 10) / 10 : 0 }));

  // 3 生命线完成度：完成 k 个阶段的学生人数；以及每个阶段已完成的人数
  const reachedDist = Array(10).fill(0) as number[];
  const stageDone = Array(9).fill(0) as number[];
  for (const u of ids) { const st = computeLifecycle(c, u); const r = st.filter((s) => s.status === "done").length; reachedDist[r]++; st.forEach((s, i) => { if (s.status === "done") stageDone[i]++; }); }

  // 4 作品迭代
  const works = one(`select count(*) n from (select distinct user_id, title from agent_works where status <> 'rejected' and user_id in (${IN}))`, ...ids);
  const versions = one(`select count(*) n from agent_works where status <> 'rejected' and user_id in (${IN})`, ...ids);
  const deployed = one(`select count(*) n from (select distinct user_id, title from agent_works where status = 'confirmed' and stage in ('deployed','in_use') and user_id in (${IN}))`, ...ids);
  const realUsers = (ids.length ? c.prepare(`select metrics from lifecycle_milestones where status = 'confirmed' and user_id in (${IN})`).all(...ids) : []).reduce((s, r) => { try { return s + (Number(JSON.parse(String((r as { metrics: string }).metrics)).real_users) || 0); } catch { return s; } }, 0);

  // 5 假设修正与验证：PDCA 轮次与检查结论、评委团质询、对局中证伪 / 现实验证
  const pd = (pids.length || ids.length ? c.prepare(`select phase, check_result r, count(*) n from pdca_rounds where (project_id in (${PIN}) or user_id in (${IN})) group by phase, check_result`).all(...pids, ...ids) : []) as { phase: string; r: string | null; n: number }[];
  const pdcaRounds = pd.reduce((s, x) => s + Number(x.n), 0), pdcaDone = pd.filter((x) => x.phase === "done").reduce((s, x) => s + Number(x.n), 0);
  const res = (k: string) => pd.filter((x) => x.r === k).reduce((s, x) => s + Number(x.n), 0);
  const hyp = (status: string) => ids.length ? one(`select count(distinct h.id) n from hypotheses h join arena_members m on m.match_id = h.match_id and m.team_id = h.team_id where h.status = ? and m.user_id in (${IN})`, status, ...ids) : 0;
  const rounds = (ids.length ? c.prepare(`select s.round_no r, count(*) n, coalesce(sum(t.cites_evidence),0) cite from dialogue_turns t join challenge_sessions s on s.id = t.session_id where t.speaker = 'student' and t.user_id in (${IN}) group by s.round_no order by s.round_no`).all(...ids) : []) as { r: number; n: number; cite: number }[];

  // 6 人机协同：学生核对认证 vs 驳回 AI 草稿；AI 起草后由学生认证的对象占比
  const certifies = pids.length ? one(`select count(*) n from onto_audit where ok = 1 and action = 'object.certify' and project_id in (${PIN})`, ...pids) : 0;
  const rejects = pids.length ? one(`select count(*) n from onto_audit where ok = 1 and action = 'object.reject' and project_id in (${PIN})`, ...pids) : 0;
  // AI 自动审核 · 备案：系统按规则核验通过的条数，与没通过、留给学生处理的条数（只统计 AI 起草的证据、HMW、赛道画像）
  const aiTabs = ["evidence_items", "hmw_questions", "track_profiles"];
  const aiVerified = pids.length ? aiTabs.reduce((s, t) => s + one(`select count(*) n from ${t} where origin = 'ai' and json_extract(source, '$.ai_verified') = 1 and status <> 'rejected' and project_id in (${PIN})`, ...pids), 0) : 0;
  const aiHeld = pids.length ? aiTabs.reduce((s, t) => s + one(`select count(*) n from ${t} where origin = 'ai' and status = 'draft' and project_id in (${PIN})`, ...pids), 0) : 0;
  const aiRejected = pids.length ? aiTabs.reduce((s, t) => s + one(`select count(*) n from ${t} where origin = 'ai' and status = 'rejected' and project_id in (${PIN})`, ...pids), 0) : 0;
  const aiUses = ids.length ? one(`select count(*) n from usage_logs where user_id in (${IN})`, ...ids) : 0;

  // 7 参与率：每次课完成（交了总结反思）的人数；人均学习证据条数（课次作答 + 学习证据事件）
  // offline：前 19 次课“线下已完成 · 系统补录”的人数，单独列出，不计入 done
  const perSession = SESSIONS.map((s) => ({ no: s.no, type: s.type,
    done: ids.length ? one(`select count(*) n from session_answers where session_no = ? and item_key = 'reflect' and user_id in (${IN})`, s.no, ...ids) : 0,
    offline: ids.length ? one(`select count(*) n from session_backfills b where b.session_no = ? and b.user_id in (${IN}) and not exists (select 1 from session_answers a where a.user_id = b.user_id and a.session_no = b.session_no and a.item_key = 'reflect')`, s.no, ...ids) : 0 }));
  const records = ids.length ? one(`select count(*) n from session_answers where user_id in (${IN})`, ...ids) + one(`select count(*) n from evidence_events where user_id in (${IN})`, ...ids) : 0;

  // 8 长期成果（教师审核通过）
  const lv = (ids.length ? c.prepare(`select kind, level, count(*) n from awards where status = 'confirmed' and user_id in (${IN}) group by kind, level`).all(...ids) : []) as { kind: string; level: string; n: number }[];

  // 学情起点：第 1 次课学情问卷（李克特 5 级）各题均分与低分（≤2）人数——基于数据的学情分析
  const profRows = (ids.length ? c.prepare(`select answer from session_answers where item_key = 'profile' and session_no = 1 and user_id in (${IN})`).all(...ids) : []) as { answer: string }[];
  const profs = profRows.map((r) => { try { return JSON.parse(r.answer) as Record<string, number>; } catch { return {}; } });
  const profile = { n: profs.length, items: PROFILE_ITEMS.map((it) => { const xs = profs.map((p) => Number(p[it.key])).filter((x) => x >= 1 && x <= 5); return { key: it.key, q: it.q, dim: it.dim, avg: avg(xs), low: xs.filter((x) => x <= 2).length }; }) };
  // 学术诚信：AI 使用申报份数、未使用 AI 的份数；课前 / 课后任务完成数
  const decl = (ids.length ? c.prepare(`select answer from session_answers where item_key = 'ai_declare' and user_id in (${IN})`).all(...ids) : []) as { answer: string }[];
  // 智能体辅助生成材料：草稿数、学生核对后采用 / 不采用的数量（人机协同的直接证据）
  const assists = (ids.length ? c.prepare(`select payload from evidence_events where kind = 'assist' and user_id in (${IN})`).all(...ids) : []) as { payload: string }[];
  const ast = assists.map((r) => { try { return (JSON.parse(String(r.payload)) as { status?: string }).status || "draft"; } catch { return "draft"; } });
  const assist = { total: ast.length, adopted: ast.filter((x) => x === "adopted").length, rejected: ast.filter((x) => x === "rejected").length, pending: ast.filter((x) => x === "draft").length };
  // FDE 真实项目：任务书、交付、验收；产业导师点评（第三方评价）；同伴作品点评
  const fde = {
    briefs: pids.length ? one(`select count(*) n from fde_briefs where project_id in (${PIN})`, ...pids) : 0,
    accepted: pids.length ? one(`select count(*) n from fde_briefs where status = 'accepted' and project_id in (${PIN})`, ...pids) : 0,
    mentorReviews: pids.length ? one(`select count(*) n from external_reviews where kind = 'mentor' and project_id in (${PIN})`, ...pids) : 0,
    peerReviews: pids.length ? one(`select count(*) n from work_reviews where hidden = 0 and tried = 1 and rating is not null and basis <> '' and length(question) >= 8 and project_id in (${PIN})`, ...pids) : 0,
    peerAdopted: pids.length ? one(`select count(*) n from work_reviews where hidden = 0 and verdict = 'adopted' and project_id in (${PIN})`, ...pids) : 0,
  };
  const integrity = { declares: decl.length, noAi: decl.filter((r) => r.answer.includes("没有使用 AI")).length, preTasks: ids.length ? one(`select count(*) n from session_answers where item_key = 'pre_task' and user_id in (${IN})`, ...ids) : 0, postTasks: ids.length ? one(`select count(*) n from session_answers where item_key = 'post_task' and user_id in (${IN})`, ...ids) : 0 };

  return {
    students: ids.length, projects: pids.length, baseline, profile, integrity, assist, fde,
    test: { paired: paired.length, pre: avg(paired.map((u) => pre[u])), post: avg(paired.map((u) => post[u])), preAll: Object.keys(pre).length, postAll: Object.keys(post).length, quizPairs: qpairs.length, quizPre: avg(qpairs.map((x) => x[0])), quizPost: avg(qpairs.map((x) => x[1])) },
    abilities,
    lifecycle: { reachedDist, stageDone },
    works: { works, versions, deployed, perWork: works ? Math.round((versions / works) * 10) / 10 : null, realUsers },
    iterate: { pdcaRounds, pdcaDone, achieved: res("achieved"), notAchieved: res("not_achieved"), insufficient: res("insufficient"), falsified: hyp("falsified"), verified: hyp("verified"), citeFirst: rounds[0] ? pct(Number(rounds[0].cite), Number(rounds[0].n)) : null, citeLast: rounds.length > 1 ? pct(Number(rounds[rounds.length - 1].cite), Number(rounds[rounds.length - 1].n)) : null },
    humanAi: { aiVerified, aiHeld, aiRejected, certifies, rejects, aiUses, rejectRate: pct(rejects, certifies + rejects) },
    participation: { perSession, perStudent: ids.length ? Math.round((records / ids.length) * 10) / 10 : 0 },
    longTerm: { entries: lv.filter((x) => x.kind === "entry").reduce((s, x) => s + Number(x.n), 0), awards: lv.filter((x) => x.kind === "award").map((x) => ({ level: x.level, n: Number(x.n) })) },
  };
}
export type Outcomes = ReturnType<typeof computeOutcomes>;
