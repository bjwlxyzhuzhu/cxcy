import "server-only";
import type { Sqlite } from "@/lib/db";
import { computeLifecycle } from "@/lib/archive";
import { SESSIONS, EVIDENCE_TEST } from "@/lib/curriculum";
import { quizOf } from "@/lib/session-content";
import { PROFILE_ITEMS } from "@/lib/session-extra";

/**
 * 个性化学习支持 · 持续诊断性反馈（对标第 8 赛道“个性化学习支持”“多维智能评价反馈”）。
 * 全部由本人的真实记录按规则生成，不调用模型、不打分、不与他人比较：
 *   前测 / 课堂小测答错的题 → 指向专门练这一点的课次；PDCA 检查“证据不足” → 补证据；
 *   作品已开发未部署 → 提醒部署确认；学情问卷里的薄弱项 → 推荐对应课次；进步 → 给出肯定。
 */
export type Tip = { level: "focus" | "tip" | "praise"; title: string; text: string; href?: string };

// 证据意识 6 题各自对应“专门练这一点”的课次
const ITEM_SESSION = [17, 16, 10, 15, 18, 21];

export function computeFeedback(c: Sqlite, userId: string): Tip[] {
  const tips: Tip[] = [];
  const rows = c.prepare("select session_no, item_key, answer, score from session_answers where user_id = ?").all(userId) as { session_no: number; item_key: string; answer: string; score: number | null }[];
  const get = (k: string, no?: number) => rows.find((r) => r.item_key === k && (no === undefined || r.session_no === no));
  const parse = (s?: string) => { try { return s ? JSON.parse(s) : null; } catch { return null; } };
  const done = new Set(rows.filter((r) => r.item_key === "reflect").map((r) => r.session_no));

  // 进步：证据意识前测 → 后测
  const pre = get("pre_test"), post = get("post_test");
  if (pre && post && Number(post.score) > Number(pre.score)) tips.push({ level: "praise", title: "证据意识有进步", text: `从第 1 次课的 ${pre.score} 分提升到 ${post.score} 分。` });

  // 下一次课
  const next = SESSIONS.find((s) => !done.has(s.no));
  if (next) tips.push({ level: "focus", title: `下一步：第 ${next.no} 次课`, text: next.title, href: `/course/${next.no}` });

  // 前测答错的题（后测之前）
  if (pre && !post) {
    const picks: number[] = parse(pre.answer)?.picks || [];
    const wrong = picks.map((p, i) => (p === EVIDENCE_TEST[i]?.answer ? -1 : i)).filter((i) => i >= 0);
    for (const i of wrong.slice(0, 2)) {
      const s = SESSIONS.find((x) => x.no === ITEM_SESSION[i]);
      tips.push({ level: "tip", title: "前测里这一点值得练", text: `“${EVIDENCE_TEST[i].q.replace(/[：:]$/, "")}”——第 ${s?.no} 次课「${s?.title}」会专门练。`, href: `/course/${s?.no}` });
    }
  }
  // 最近一次课堂小测后测仍答错的题
  const lastQuiz = rows.filter((r) => r.item_key === "quiz_post").sort((a, b) => b.session_no - a.session_no)[0];
  if (lastQuiz) {
    const idx = quizOf(lastQuiz.session_no), picks: number[] = parse(lastQuiz.answer)?.picks || [];
    const miss = idx.filter((qi, k) => picks[k] !== EVIDENCE_TEST[qi].answer);
    if (miss.length) tips.push({ level: "tip", title: `第 ${lastQuiz.session_no} 次课后测还有 ${miss.length} 题没掌握`, text: `回看：“${EVIDENCE_TEST[miss[0]].q.replace(/[：:]$/, "")}”`, href: `/course/${lastQuiz.session_no}` });
  }

  // PDCA 检查“证据不足”
  const proj = c.prepare("select project_id from project_members where user_id = ? order by joined_at limit 1").get(userId) as { project_id: string } | undefined;
  const insufficient = Number((c.prepare(`select count(*) n from pdca_rounds where check_result = 'insufficient' and ${proj ? "project_id = ?" : "user_id = ?"}`).get(proj?.project_id || userId) as { n: number }).n);
  if (insufficient) tips.push({ level: "tip", title: `有 ${insufficient} 轮 PDCA 结论是“证据不足”`, text: "补一条行为证据（试用记录、付费、预约、使用数据）再判断，比多写几句观点更有力。", href: "/me/archive" });

  // 生命线：已开发未部署
  const st = Object.fromEntries(computeLifecycle(c, userId).map((s) => [s.key, s.status]));
  if (st.develop === "done" && st.deploy !== "done" && done.has(15)) tips.push({ level: "tip", title: "作品已开发，还没确认部署", text: "提交一个可访问的“已部署”版本，请老师打开链接确认。", href: "/me/archive#works" });

  // 学情问卷中的薄弱项
  const prof = parse(get("profile", 1)?.answer);
  if (prof) {
    const low = PROFILE_ITEMS.filter((it) => Number(prof[it.key]) <= 2);
    const map: Record<string, number> = { ai_verify: 15, ai_ethic: 15, interview: 6, digital: 8, idea: 9, team: 5 };
    for (const it of low.slice(0, 2)) if (map[it.key]) tips.push({ level: "tip", title: `起点自评：${it.dim}`, text: `“${it.q}”你选了较低分，第 ${map[it.key]} 次课可以重点补上。`, href: `/course/${map[it.key]}` });
  }
  return tips.slice(0, 6);
}
