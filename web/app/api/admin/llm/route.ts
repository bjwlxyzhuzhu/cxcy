import { NextResponse } from "next/server";
import OpenAI from "openai";
import { getProfile } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import type { PlatformLLM } from "@/lib/ai/platform";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 平台模型配置（仅管理员）。存 app_config.key = 'llm'。
 *   GET  → 当前配置（密钥只返回末 4 位）
 *   POST { action: "save", base_url, api_key?, model, enabled, label } → 保存；api_key 留空表示沿用原密钥
 *   POST { action: "test", ... } → 用填写的（或已保存的）配置发一次极短的请求，返回是否连通与耗时
 *   POST { action: "models", mode, base_url, api_key? } → 向服务商拉取可用模型列表（管理员点“获取模型”时才调用）
 * 两种接入方式：DeepSeek 官网 / TokenOne 中转站；地址来自环境变量 LLM_DEEPSEEK_BASE_URL、TOKENONE_BASE_URL（代码不写死域名）。
 */
type Mode = "deepseek" | "tokenone";
const MODES: Mode[] = ["deepseek", "tokenone"];
const presets = () => ({
  deepseek: (process.env.LLM_DEEPSEEK_BASE_URL || process.env.CHAT_BASE_URL || "").trim(),
  tokenone: (process.env.TOKENONE_BASE_URL || "").trim(),
});
/** 规范化接口地址：去掉末尾斜杠；TokenOne（new-api 中转）的 OpenAI 兼容接口在 /v1 下，没写就补上 */
function normBase(mode: Mode, raw: string) {
  let u = raw.trim().replace(/\/+$/, "").slice(0, 300);
  if (mode === "tokenone" && u && !/\/v\d+$/i.test(u)) u += "/v1";
  return u;
}
async function adminOnly() {
  const p = await getProfile();
  return p && (p as { role?: string }).role === "admin" ? p : null;
}
function load(): PlatformLLM | null {
  const r = sqlite().prepare("select value from app_config where key = 'llm'").get() as { value: string } | undefined;
  try { return r ? (JSON.parse(String(r.value)) as PlatformLLM) : null; } catch { return null; }
}
const isUrl = (s: string) => /^https?:\/\/[^\s]+$/i.test(s);

export async function GET() {
  if (!(await adminOnly())) return NextResponse.json({ error: "仅管理员可配置模型" }, { status: 403 });
  const v = load();
  const updated = (sqlite().prepare("select updated_at from app_config where key = 'llm'").get() as { updated_at: string } | undefined)?.updated_at || null;
  return NextResponse.json({
    mode: (v as { mode?: Mode } | null)?.mode || "deepseek", presets: presets(),
    base_url: v?.base_url || "", model: v?.model || "", label: v?.label || "", enabled: !!v?.enabled,
    has_key: !!v?.api_key, key_tail: v?.api_key ? v.api_key.slice(-4) : "", updated_at: updated,
    env_fallback: !!process.env.CHAT_API_KEY,
  });
}

export async function POST(req: Request) {
  if (!(await adminOnly())) return NextResponse.json({ error: "仅管理员可配置模型" }, { status: 403 });
  let b: { action?: string; mode?: string; base_url?: string; api_key?: string; model?: string; enabled?: boolean; label?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const old = load();
  const mode: Mode = MODES.includes(b.mode as Mode) ? (b.mode as Mode) : "deepseek";
  const base = normBase(mode, String(b.base_url || "") || presets()[mode]);
  // 留空沿用已保存的密钥——但只在接口地址没变时，避免把一家服务商的密钥发给另一家
  const typed = String(b.api_key || "").trim();
  const reuse = !typed && !!old?.api_key && old.base_url === base;
  if (!typed && old?.api_key && !reuse) return NextResponse.json({ error: "换了接入方式或接口地址，请重新填写这家服务商的 API Key" }, { status: 400 });
  const cfg: PlatformLLM & { mode: Mode } = {
    mode,
    base_url: base,
    api_key: typed || (reuse ? old!.api_key : ""),
    model: String(b.model || "").trim().slice(0, 100),
    enabled: b.enabled !== false,
    label: String(b.label || "").trim().slice(0, 40),
  };
  if (!isUrl(cfg.base_url)) return NextResponse.json({ error: "接口地址需以 http:// 或 https:// 开头（服务器环境变量没配置时，请在页面上填写）" }, { status: 400 });
  if (b.action === "models") {
    if (!cfg.api_key) return NextResponse.json({ error: "请先填写 API Key，再点“获取模型”" }, { status: 400 });
    try {
      const r = await fetch(cfg.base_url + "/models", { headers: { Authorization: `Bearer ${cfg.api_key}` }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
      const j = (await r.json().catch(() => ({}))) as { data?: { id?: string }[]; error?: { message?: string } | string };
      if (!r.ok) {
        const m = typeof j.error === "string" ? j.error : j.error?.message || `HTTP ${r.status}`;
        return NextResponse.json({ error: (r.status === 401 ? "API Key 无效或已过期：" : "获取失败：") + m.slice(0, 160) }, { status: 400 });
      }
      const models = [...new Set((j.data || []).map((x) => String(x.id || "")).filter(Boolean))].sort().slice(0, 300);
      if (!models.length) return NextResponse.json({ error: "服务商没有返回可用模型，请检查 Key 的权限或分组" }, { status: 400 });
      return NextResponse.json({ ok: true, models });
    } catch (e) {
      return NextResponse.json({ error: "连接失败：" + (e instanceof Error ? e.message : "未知错误").slice(0, 160) }, { status: 502 });
    }
  }
  if (!cfg.model) return NextResponse.json({ error: "请填写模型名称" }, { status: 400 });
  if (!cfg.api_key) return NextResponse.json({ error: "请填写 API Key" }, { status: 400 });

  if (b.action === "test") {
    const t0 = Date.now();
    try {
      const client = new OpenAI({ baseURL: cfg.base_url, apiKey: cfg.api_key });
      const r = await Promise.race([
        client.chat.completions.create({ model: cfg.model, messages: [{ role: "user", content: "只回复一个字：好" }], max_tokens: 8 }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("20 秒内没有响应")), 20_000)),
      ]);
      return NextResponse.json({ ok: true, ms: Date.now() - t0, reply: (r.choices[0]?.message?.content || "").slice(0, 40) });
    } catch (e) {
      return NextResponse.json({ ok: false, ms: Date.now() - t0, error: (e instanceof Error ? e.message : "连接失败").slice(0, 300) });
    }
  }
  if (b.action === "save") {
    sqlite().prepare(`insert into app_config (key, value, updated_at) values ('llm', ?, ?)
      on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at`).run(JSON.stringify(cfg), new Date().toISOString());
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
