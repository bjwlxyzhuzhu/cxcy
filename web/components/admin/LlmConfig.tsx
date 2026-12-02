"use client";
// 模型配置（仅管理员）：填写兼容 OpenAI 接口格式的服务（DeepSeek 官方接口、中转站等）。
// 保存前可“测试连接”；密钥只在服务器保存，页面上只显示末 4 位。学生 / 教师自己绑定的密钥优先于这里。
import { useEffect, useState } from "react";
import { Section, Insight, C } from "@/components/ui/kit";
import { Btn, Tag, api, field, lab } from "@/components/arena/ui";

type Cfg = { base_url: string; model: string; label: string; enabled: boolean; has_key: boolean; key_tail: string; updated_at: string | null; env_fallback: boolean };

export default function LlmConfig() {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [f, setF] = useState({ label: "", base_url: "", api_key: "", model: "", enabled: true });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = async () => {
    try { const r = await api<Cfg>("/api/admin/llm"); setCfg(r); setF({ label: r.label, base_url: r.base_url, api_key: "", model: r.model, enabled: r.enabled || !r.base_url }); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  };
  useEffect(() => { load(); }, []);
  const run = async (action: "test" | "save") => {
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ ok: boolean; ms?: number; reply?: string; error?: string }>("/api/admin/llm", { body: { action, ...f } });
      if (action === "test") setMsg(r.ok ? { ok: true, text: `连接成功，用时 ${((r.ms || 0) / 1000).toFixed(1)} 秒，模型回复：${r.reply || "（空）"}` } : { ok: false, text: `连接失败：${r.error}` });
      else { setMsg({ ok: true, text: "已保存，立即生效（小创、评委团、数字用户群等都改用这个模型）" }); load(); }
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(false); }
  };
  if (!cfg) return <Section>{msg ? msg.text : "加载中…"}</Section>;
  return (
    <Section title="模型配置" extra={cfg.has_key ? <Tag color={cfg.enabled ? C.ok : C.warn}>{cfg.enabled ? "已启用" : "已停用"} · 密钥末 4 位 {cfg.key_tail}</Tag> : <Tag color={C.warn}>未配置</Tag>}>
      <Insight>平台默认的大模型：小创、评委团、数字用户群、AI 起草都用它。填写服务商提供的“兼容 OpenAI 格式”的接口地址、API Key 和模型名称，先测试连接再保存。学生或教师在账户中心绑定了自己的密钥时，优先用他们自己的。</Insight>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))", gap: 12 }}>
        <label><span style={lab}>名称（自己看的备注，如“DeepSeek 官方”“中转站”）</span><input style={field} value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></label>
        <label><span style={lab}>接口地址（Base URL）</span><input style={field} value={f.base_url} onChange={(e) => setF({ ...f, base_url: e.target.value })} placeholder="服务商文档里的 Base URL，以 https:// 开头" /></label>
        <label><span style={lab}>API Key{cfg.has_key ? "（留空 = 沿用已保存的密钥）" : ""}</span><input type="password" autoComplete="off" style={field} value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })} placeholder={cfg.has_key ? `已保存，末 4 位 ${cfg.key_tail}` : "sk-…"} /></label>
        <label><span style={lab}>模型名称</span><input style={field} value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} placeholder="以服务商文档为准" /></label>
      </div>
      <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 12, fontSize: 15 }}>
        <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> 启用（取消勾选后回退到服务器环境变量{cfg.env_fallback ? "里的模型" : "；环境变量也没配置时，评委团改用题库"}）
      </label>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
        <Btn ghost disabled={busy} onClick={() => run("test")}>{busy ? "请稍候…" : "测试连接"}</Btn>
        <Btn disabled={busy} onClick={() => run("save")}>保存</Btn>
        {cfg.updated_at && <span style={{ fontSize: 14, color: "var(--mut)" }}>上次保存 {new Date(cfg.updated_at).toLocaleString("zh-CN", { hour12: false })}</span>}
      </div>
      {msg && <div style={{ marginTop: 10, fontSize: 15, color: msg.ok ? "color-mix(in srgb, #15803D, #fff var(--lift, 0%))" : "color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))" }}>{msg.text}</div>}
      <div style={{ marginTop: 12, fontSize: 14, color: "var(--mut)", lineHeight: 1.7 }}>提示：密钥只保存在学校服务器上，任何页面都不会显示完整密钥。用量按服务商计费；平台按积分限制每位学生的调用次数（账号管理里可调整积分）。</div>
    </Section>
  );
}
