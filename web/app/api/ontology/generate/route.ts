import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { resolveAIClient } from "@/lib/ai/resolve";
import { getCredits, deductCredits } from "@/lib/credits";
import { COST } from "@/lib/ai/models";
import { runAction, ActionError } from "@/lib/ontology";
import { projectRole } from "@/lib/ontology/engine";
import { GEN_STEPS, buildContext, genMessages, precheck, verifyPlan, type GenStep } from "@/lib/ontology/generate";
import { pickJson } from "@/lib/ontology/extract";

export const runtime = "nodejs";
export const maxDuration = 120;

/**
 * AI 起草本步：{ project_id, step: track | brief | v01 | test | v02 }
 * 依据已认证对象起草草稿与关系；按“文本生成”扣积分（用自己的密钥不扣；起草成功后才扣）。
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录，请先登录" }, { status: 401 });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const projectId = String(b.project_id || "");
  const step = String(b.step || "") as GenStep;
  if (!GEN_STEPS.includes(step)) return NextResponse.json({ error: "这一步不需要 AI 起草" }, { status: 400 });
  const c = sqlite();
  if (!projectRole(c, user.id, projectId)) return NextResponse.json({ error: "只能操作自己所在项目的内容" }, { status: 403 });
  const pre = precheck(c, projectId, step);
  if (pre) return NextResponse.json({ error: pre }, { status: 400 });

  const { client, model, usingOwnKey } = await resolveAIClient(user.id, "chat");
  if (!usingOwnKey && (await getCredits(user.id).catch(() => 0)) < COST.text) return NextResponse.json({ error: "积分不足，请联系老师" }, { status: 402 });

  const ctx = buildContext(c, projectId, step);
  // 有的模型（或中转站）不支持 json_object 模式、或推理模型把额度耗在思考上返回空内容：第一次拿不到 JSON 时去掉该参数再试一次
  const ask = async (json: boolean) => {
    const r = await client.chat.completions.create({
      model, max_tokens: 4000, temperature: 0.4, messages: genMessages(step, ctx), ...(json ? { response_format: { type: "json_object" } } : {}),
    } as never) as unknown as { choices: { message: { content: string; reasoning_content?: string }; finish_reason?: string }[] };
    const ch = r.choices?.[0];
    finish = ch?.finish_reason || "";
    return ch?.message?.content || ch?.message?.reasoning_content || "";
  };
  let raw = "", finish = "";
  try {
    raw = await ask(true).catch(() => "");
    if (!pickJson(raw)) raw = await ask(false);
  } catch (e) {
    return NextResponse.json({ error: "AI 起草失败：" + (e instanceof Error ? e.message : "未知错误") }, { status: 502 });
  }
  if (!raw.trim()) return NextResponse.json({ error: `AI 没有返回内容（模型 ${model}${finish ? "，结束原因 " + finish : ""}）。请稍后重试；若一直如此，请老师在后台“模型配置”里点“测试连接”看看能否正常回复。` }, { status: 502 });
  if (!pickJson(raw)) {
    console.warn("[ontology/generate] 模型返回的不是 JSON", { step, model, head: raw.slice(0, 300) });
    return NextResponse.json({ error: `AI 返回的不是规定格式（模型 ${model}），请重试一次。` }, { status: 502 });
  }
  const { plan, warnings } = verifyPlan(step, raw, ctx);
  let created: Record<string, number>;
  try {
    created = runAction<{ created: Record<string, number> }>("draft.generate", { userId: user.id, kind: "ai" }, { project_id: projectId, step, plan }).created;
  } catch (e) {
    if (e instanceof ActionError) {
      if (e.status === 422) console.warn("[ontology/generate] 起草内容全部未通过校验", { step, model, warnings, head: raw.slice(0, 300) });
      // 把被剔除的原因一并告诉学生，便于判断是资料不够还是数值对不上
      const why = warnings.length ? `原因：${warnings.slice(0, 3).join("；")}` : "";
      return NextResponse.json({ error: [e.message, why].filter(Boolean).join("。"), warnings }, { status: e.status });
    }
    throw e;
  }
  let remaining: number | null = null;
  if (!usingOwnKey) {
    const r = await deductCredits(user.id, "ontology_generate", COST.text, { step, model }).catch(() => null);
    remaining = r?.ok ? r.remaining : null;
  }
  return NextResponse.json({ created, warnings, remaining });
}
