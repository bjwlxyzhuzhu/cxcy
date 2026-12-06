import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { db, sqlite } from "@/lib/db";
import { isTeacher } from "@/lib/arena";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 假设回放（教师大屏）：把对局里的一条假设从“交锋被追问 → 写成假设 → 证伪修正 / 现实验证”按时间顺序还原出来。
 *  - 只读，不改任何记录；已结束的对局同样可以回放（例如第 20 次课回放第 18 次课的对局）。
 *  - 关联方式：假设记录了提出时的轮次与对手角色（persona_id），交锋会话的 scenario 为 'arena:<对局>:<角色>'，
 *    取同队、同轮、同角色的会话；该角色没有会话时退回同队同轮的全部会话。
 *  - “被追问证据”次数只用于排序和画面提示，不入库、不计分。
 *  - 只返回队名、席位与角色名，不返回学生姓名。
 */

type Hyp = {
  id: string; team_id: string; created_by: string | null; persona_id: string | null; round_no: number; text: string; status: string;
  reason: string | null; revision: string | null; evidence: string | null; evidence_url: string | null; review_note: string | null;
  created_at: string; updated_at: string; team: string; team_code: string; venture: string | null;
};
type Sess = { id: string; user_id: string; team_code: string; round_no: number; scenario: string; started_at: string; demand: number; cite: number; n: number };
type Turn = { id: number; session_id: string; speaker: string; content: string; cites_evidence: number; demands_evidence: number; created_at: string };

const parse = (s: unknown): Record<string, string> => {
  if (typeof s !== "string") return {};
  try { return JSON.parse(s) as Record<string, string>; } catch { return {}; }
};

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const admin = db();
  const url = new URL(req.url);
  const id = url.searchParams.get("id") || "";
  const pick = url.searchParams.get("hyp") || "";
  const q = sqlite();
  const match = q.prepare("select id, teacher_id, title, scenario, status, round_no, rounds from arena_matches where id = ?").get(id) as
    { id: string; teacher_id: string; title: string; scenario: string; status: string; round_no: number; rounds: number } | undefined;
  if (!match) return NextResponse.json({ error: "对局不存在" }, { status: 404 });
  if (match.teacher_id !== user.id && !(await isTeacher(admin, user.id))) return NextResponse.json({ error: "回放仅教师可看" }, { status: 403 });

  const hyps = q.prepare(
    `select h.id, h.team_id, h.created_by, h.persona_id, h.round_no, h.text, h.status, h.reason, h.revision, h.evidence, h.evidence_url, h.review_note,
            h.created_at, h.updated_at, t.name team, t.team_code, t.venture
     from hypotheses h join arena_teams t on t.id = h.team_id where h.match_id = ? order by h.created_at`
  ).all(id) as Hyp[];

  // 本局全部交锋会话（按会话汇总被追问 / 带证据次数）
  const sessions = q.prepare(
    `select s.id, s.user_id, s.team_code, s.round_no, s.scenario, s.started_at,
            coalesce(sum(case when t.speaker <> 'student' then t.demands_evidence else 0 end), 0) demand,
            coalesce(sum(case when t.speaker = 'student' then t.cites_evidence else 0 end), 0) cite, count(t.id) n
     from challenge_sessions s left join dialogue_turns t on t.session_id = s.id
     where s.scenario >= ? and s.scenario < ? group by s.id order by s.started_at`
  ).all(`arena:${id}:`, `arena:${id};`) as Sess[];
  const personaOf = (scenario: string) => scenario.split(":")[2] || "";

  const linked = (h: Hyp): Sess[] => {
    const same = sessions.filter((s) => s.team_code === h.team_code && Number(s.round_no) === Number(h.round_no));
    const byPersona = h.persona_id ? same.filter((s) => personaOf(s.scenario) === h.persona_id) : [];
    return byPersona.length ? byPersona : same;
  };

  // 角色名与头像类型
  const pids = [...new Set([...hyps.map((h) => h.persona_id), ...sessions.map((s) => personaOf(s.scenario))].filter(Boolean) as string[])];
  const personas: Record<string, { label: string; role_type: string; kind: string }> = {};
  if (pids.length) {
    const rows = q.prepare(`select id, label, role_type, kind from personas where id in (${pids.map(() => "?").join(",")})`).all(...pids) as
      { id: string; label: string; role_type: string; kind: string }[];
    for (const r of rows) personas[r.id] = { label: r.label, role_type: r.role_type, kind: r.kind };
  }
  const seatOf: Record<string, number> = {};
  for (const r of q.prepare("select user_id, seat from arena_members where match_id = ?").all(id) as { user_id: string; seat: number }[]) seatOf[r.user_id] = Number(r.seat);

  const ORDER: Record<string, number> = { falsified: 0, verified: 1, verifying: 2, pending: 3 };
  const list = hyps.map((h) => {
    const ss = linked(h);
    return {
      id: h.id, team: h.team, round: Number(h.round_no), text: h.text, status: h.status,
      persona: h.persona_id ? personas[h.persona_id]?.label || "" : "",
      pressed: ss.reduce((s, x) => s + Number(x.demand), 0),
    };
  }).sort((a, b) => b.pressed - a.pressed || (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9));

  const h = hyps.find((x) => x.id === pick) || hyps.find((x) => x.id === list[0]?.id);
  if (!h) return NextResponse.json({ match, list, replay: null });

  // —— 时间线：交锋原话 + 假设的每一次状态变化，按时间排序 ——
  type Step =
    | { kind: "turn"; at: string; speaker: "student" | "agent"; seat: number; persona: string; role_type: string; content: string; cites: boolean; demands: boolean }
    | { kind: "hypothesis" | "falsify" | "verify_submit" | "verify"; at: string; seat: number; points: number };
  const steps: Step[] = [];
  const ss = linked(h);
  if (ss.length) {
    const turns = q.prepare(
      `select id, session_id, speaker, content, cites_evidence, demands_evidence, created_at from dialogue_turns
       where session_id in (${ss.map(() => "?").join(",")}) order by created_at, turn_index`
    ).all(...ss.map((s) => s.id)) as Turn[];
    const sOf = Object.fromEntries(ss.map((s) => [s.id, s]));
    // 一场交锋可能很长：保留最后 8 句（被追问到写下假设的那一段）
    for (const t of turns.slice(-8)) {
      const s = sOf[t.session_id];
      const p = personas[personaOf(s.scenario)] || { label: "对手", role_type: "judge", kind: "role" };
      steps.push({
        kind: "turn", at: t.created_at, speaker: t.speaker === "student" ? "student" : "agent", seat: seatOf[s.user_id] ?? 0,
        persona: p.label, role_type: p.role_type, content: t.content, cites: !!t.cites_evidence, demands: !!t.demands_evidence,
      });
    }
  }
  const evs = q.prepare(
    "select kind, user_id, points, payload, created_at from arena_events where match_id = ? and team_id = ? and kind in ('hypothesis','falsify','verify_submit','verify') order by id"
  ).all(id, h.team_id) as { kind: Step["kind"]; user_id: string | null; points: number; payload: string; created_at: string }[];
  const key = h.text.slice(0, 120);
  for (const e of evs) {
    if (parse(e.payload).text !== key) continue;
    steps.push({ kind: e.kind as "hypothesis", at: e.created_at, seat: e.user_id ? seatOf[e.user_id] ?? 0 : 0, points: Number(e.points) });
  }
  if (!steps.some((s) => s.kind === "hypothesis")) steps.push({ kind: "hypothesis", at: h.created_at, seat: h.created_by ? seatOf[h.created_by] ?? 0 : 0, points: 0 });
  // 交锋在前、假设在后：同一时刻按“对话 → 提出 → 证伪 / 提交 → 确认”排序
  const RANK: Record<string, number> = { turn: 0, hypothesis: 1, falsify: 2, verify_submit: 2, verify: 3 };
  steps.sort((a, b) => a.at.localeCompare(b.at) || RANK[a.kind] - RANK[b.kind]);

  const pr = h.persona_id ? personas[h.persona_id] : undefined;
  return NextResponse.json({
    match, list,
    replay: {
      id: h.id, team: h.team, venture: h.venture || "", round: Number(h.round_no), text: h.text, status: h.status,
      seat: h.created_by ? seatOf[h.created_by] ?? 0 : 0,
      persona: pr ? { label: pr.label, role_type: pr.role_type, kind: pr.kind } : null,
      reason: h.reason || "", revision: h.revision || "", evidence: h.evidence || "", evidence_url: h.evidence_url || "", review_note: h.review_note || "",
      pressed: ss.reduce((s, x) => s + Number(x.demand), 0), cited: ss.reduce((s, x) => s + Number(x.cite), 0),
      steps,
    },
  });
}
