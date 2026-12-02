import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { resolveAIClient } from "@/lib/ai/resolve";
import { hasPlatformModel } from "@/lib/ai/platform";
import { getCredits, deductCredits } from "@/lib/credits";
import { COST } from "@/lib/ai/models";
import { SESSIONS } from "@/lib/curriculum";
import { contentOf } from "@/lib/session-content";
import { projectOf } from "@/lib/archive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 小创 · 本课助手：学生用智能体辅助生成本次课需要的学习材料，并留下证据。
 *   每次生成都记一条 evidence_events（kind = 'assist'，状态 = 草稿）；
 *   学生必须回来标记“核对后采用（写改了什么）”或“不采用（写为什么）”——这条人工判断才是学习证据。
 * 不替学生交作业：生成的是草稿，不会自动写进项目或作答。
 */
const TASKS: Record<string, { label: string; prompt: (o: string) => string }> = {
  draft: { label: "生成草稿", prompt: (o) => `请为本次课起草一份「${o}」，结构清楚、可直接修改。凡是需要真实数据或用户原话的地方，用【待补：……】标出，不要编造。` },
  clarify: { label: "帮我写清楚", prompt: () => "请帮我把下面的想法改写得更清楚、更具体，并指出还缺哪些信息。保留我的原意，不要替我加新观点。" },
  critique: { label: "帮我挑毛病", prompt: () => "请像评委一样，指出下面内容里最薄弱的 3 处，每处说明为什么、需要什么证据来补。只提问题，不替我改写。" },
  explain: { label: "讲解概念", prompt: () => "请用大学生能听懂的话讲解下面的概念，配一个与钛材、周秦文化或文旅相关的例子，最后出一道自测小题。" },
};

export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const no = Number(new URL(req.url).searchParams.get("session")) || 0;
  const rows = sqlite().prepare("select id, title, payload, created_at from evidence_events where user_id = ? and kind = 'assist' order by created_at desc limit 50").all(user.id) as { id: number; title: string; payload: string; created_at: string }[];
  const items = rows.map((r) => ({ id: r.id, title: r.title, created_at: r.created_at, ...(JSON.parse(String(r.payload)) as Record<string, unknown>) })).filter((x) => !no || (x as { session?: number }).session === no);
  return NextResponse.json({ items, tasks: Object.entries(TASKS).map(([k, v]) => ({ key: k, label: v.label })), model: hasPlatformModel() });
}

export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: { action?: string; session_no?: number; task?: string; text?: string; id?: number; decision?: string; note?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const c = sqlite();

  // 学生对草稿的人工判断：采用（改了什么）/ 不采用（为什么）
  if (b.action === "verify") {
    const row = c.prepare("select id, payload from evidence_events where id = ? and user_id = ? and kind = 'assist'").get(Number(b.id), user.id) as { id: number; payload: string } | undefined;
    if (!row) return NextResponse.json({ error: "记录不存在" }, { status: 404 });
    const decision = b.decision === "adopt" ? "adopted" : b.decision === "reject" ? "rejected" : "";
    const note = String(b.note || "").trim().slice(0, 500);
    if (!decision) return NextResponse.json({ error: "请选择采用或不采用" }, { status: 400 });
    if (note.length < 5) return NextResponse.json({ error: decision === "adopted" ? "请写一句你改了什么、核对了什么" : "请写一句为什么不采用" }, { status: 400 });
    const p = JSON.parse(String(row.payload));
    c.prepare("update evidence_events set payload = ? where id = ?").run(JSON.stringify({ ...p, status: decision, note, judged_at: new Date().toISOString() }), row.id);
    return NextResponse.json({ ok: true });
  }

  const no = Math.round(Number(b.session_no));
  const s = SESSIONS.find((x) => x.no === no), ct = contentOf(no);
  const task = TASKS[String(b.task)];
  const text = String(b.text || "").trim().slice(0, 3000);
  if (!s || !ct || !task) return NextResponse.json({ error: "参数不完整" }, { status: 400 });
  if (b.task !== "draft" && text.length < 4) return NextResponse.json({ error: "请先写下你的内容或问题" }, { status: 400 });

  const ai = await resolveAIClient(user.id, "chat");
  if (!ai.usingOwnKey && !hasPlatformModel()) return NextResponse.json({ error: "平台还没有配置大模型，请联系管理员在后台“模型配置”中设置" }, { status: 503 });
  if (!ai.usingOwnKey) {
    const credits = await getCredits(user.id).catch(() => 0);
    if (credits < COST.chat) return NextResponse.json({ error: "积分不足，请联系老师补充，或在账户中心绑定自己的 API Key" }, { status: 402 });
  }
  const output = s.outputs.split(/[、，,（(]/)[0];
  const proj = projectOf(c, user.id);
  const sys = `你是“小创”，《创新创业基础》课程的学习助手。本次是第 ${no} 次课「${s.title}」。本次目标：${ct.goals.join("；")}。核心观点：${ct.core}
规则：1. 你给的是草稿或建议，学生必须自己核对、修改、判断；2. 不编造数据、案例、用户原话和出处，需要真实信息处用【待补：……】标出；3. 中文，条理清楚，不超过 600 字；4. 不替学生完成测验或反思。${proj ? `\n学生的团队项目：${proj.name}。` : ""}`;
  const msg = `${task.prompt(output)}${text ? `\n\n我的内容：\n${text}` : ""}`;
  let answer = "";
  try {
    const r = await Promise.race([
      ai.client.chat.completions.create({ model: ai.model, messages: [{ role: "system", content: sys }, { role: "user", content: msg }], max_tokens: 1200 }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("模型 40 秒内没有响应，请稍后再试")), 40_000)),
    ]);
    answer = (r.choices[0]?.message?.content || "").trim();
  } catch (e) { return NextResponse.json({ error: "AI 调用失败：" + (e instanceof Error ? e.message : "未知错误") }, { status: 502 }); }
  if (!answer) return NextResponse.json({ error: "模型没有返回内容" }, { status: 502 });
  if (!ai.usingOwnKey) await deductCredits(user.id, "chat", COST.chat, { model: ai.model, kind: "assist", session: no }).catch(() => null);
  const r = c.prepare("insert into evidence_events (user_id, project_id, kind, title, payload) values (?, ?, 'assist', ?, ?) returning id")
    .get(user.id, proj?.id || null, `第 ${no} 次课 · ${task.label}`.slice(0, 120), JSON.stringify({ session: no, task: b.task, q: text.slice(0, 1500), a: answer.slice(0, 6000), model: ai.model, status: "draft" })) as { id: number };
  return NextResponse.json({ ok: true, id: r.id, answer });
}
