import "server-only";
import { resolveAIClient } from "@/lib/ai/resolve";
import { getCredits, deductCredits } from "@/lib/credits";
import { COST } from "@/lib/ai/models";
import { hasPlatformModel } from "@/lib/ai/platform";

/**
 * AI 评委团（群体智能体，借鉴演知思政的“对抗质询”）：固定 5 位角色，只提问、不打分。
 * 有模型可用时由模型按作品与本轮计划生成质询；没有密钥、积分不足或调用失败时用规则题库，
 * 保证公开课现场断网也能上。
 */
export const JUDGES = [
  { key: "investor", label: "投资人", icon: "💼" },
  { key: "contest", label: "比赛评委", icon: "🏅" },
  { key: "industry", label: "产业导师", icon: "🏭" },
  { key: "user", label: "用户代表", icon: "🙋" },
  { key: "policy", label: "政策专家", icon: "📜" },
] as const;

export type JudgeQ = { role: string; label: string; icon: string; q: string };

const RULES: Record<string, string[]> = {
  investor: ["如果用户要为它付钱，谁来付、付多少？你有哪怕一位用户愿意付费的证据吗？", "同样的需求，用户现在花多少钱、多少时间解决？你省下了多少？"],
  contest: ["你说的“{x}”，证据是什么？是用户的行为数据，还是只是态度？", "和现有的免费工具相比，你的作品不可替代的地方在哪里？"],
  industry: ["在真实的车间 / 景区 / 门店里，网络、设备、人员条件允许这样用吗？", "行业里有没有标准或规范，会让这个方案用不起来？"],
  user: ["我第一次打开你的作品，30 秒内能完成什么？卡在哪一步？", "如果明天我不用它了，最可能是因为什么？你问过真实用户吗？"],
  policy: ["作品会接触哪些用户数据？存在哪里、谁能看到？", "AI 生成的内容如果出错，责任由谁承担？你怎么提示用户？"],
};

function ruleQuestions(focus: string, seed: number): JudgeQ[] {
  const x = (focus || "这个作品能解决用户的问题").slice(0, 24);
  return JUDGES.map((j, i) => {
    const pool = RULES[j.key];
    return { role: j.key, label: j.label, icon: j.icon, q: pool[(seed + i) % pool.length].replace("{x}", x) };
  });
}

/** 生成 5 位评委的质询。返回 source：ai / rule */
export async function judgeQuestions(userId: string, ctx: { project: string; work: string; plan: string; doNote: string; session: string }, seed: number): Promise<{ items: JudgeQ[]; source: "ai" | "rule"; note?: string }> {
  const fallback = (note?: string) => ({ items: ruleQuestions(ctx.plan, seed), source: "rule" as const, note });
  let ai: Awaited<ReturnType<typeof resolveAIClient>>;
  try { ai = await resolveAIClient(userId, "chat"); } catch { return fallback(); }
  if (!ai.usingOwnKey && !hasPlatformModel()) return fallback("未配置模型，使用题库质询");
  if (!ai.usingOwnKey) {
    try { if ((await getCredits(userId)) < COST.chat) return fallback("积分不足，使用题库质询"); } catch { return fallback(); }
  }
  const sys = `你是创新创业课堂上的“评委团”，由 5 位角色组成：${JUDGES.map((j) => j.label).join("、")}。
任务：针对学生的智能体作品和本轮计划，每位角色各提 1 个尖锐但具体的质询问题，重点追问“证据从哪来”。
要求：只提问，不评价、不打分、不给答案；每个问题不超过 60 字；不要编造学生没提到的数据。
只输出 JSON 数组：[{"role":"investor|contest|industry|user|policy","q":"……"}]`;
  const msg = `课次：${ctx.session}\n项目：${ctx.project || "（未命名）"}\n作品：${ctx.work || "（尚未提交作品版本）"}\n本轮计划：${ctx.plan || "（空）"}\n执行记录：${ctx.doNote || "（空）"}`;
  try {
    const res = await Promise.race([
      ai.client.chat.completions.create({ model: ai.model, messages: [{ role: "system", content: sys }, { role: "user", content: msg }], max_tokens: 800 }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("超时")), 25_000)),
    ]);
    const text = res.choices[0]?.message?.content || "";
    const arr = JSON.parse(text.slice(text.indexOf("["), text.lastIndexOf("]") + 1)) as { role?: string; q?: string }[];
    const items: JudgeQ[] = JUDGES.map((j, i) => {
      const hit = arr.find((a) => a.role === j.key) || arr[i];
      const q = String(hit?.q || "").trim().slice(0, 120);
      return { role: j.key, label: j.label, icon: j.icon, q: q || ruleQuestions(ctx.plan, seed)[i].q };
    });
    if (!ai.usingOwnKey) await deductCredits(userId, "chat", COST.chat, { model: ai.model, kind: "judge_panel" }).catch(() => null);
    return { items, source: "ai" };
  } catch {
    return fallback("模型暂时不可用，使用题库质询");
  }
}
