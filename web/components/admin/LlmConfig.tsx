"use client";
// 模型配置（仅管理员）：两种接入方式——DeepSeek 官网获取的 Key，或 TokenOne 中转站的 Key。
// 填好 API Key 后点“获取模型”向服务商拉取可用模型，再选一个；保存前可“测试连接”。
// 接口地址由服务器环境变量提供（LLM_DEEPSEEK_BASE_URL / TOKENONE_BASE_URL），没配置时可在页面上填写。
// 密钥只在服务器保存，页面上只显示末 4 位。学生 / 教师自己绑定的密钥优先于这里。
import { useEffect, useState } from "react";
import { Section, Insight, C } from "@/components/ui/kit";
import { Btn, Tag, api, field, lab } from "@/components/arena/ui";
import ModelSelect from "@/components/ModelSelect";

type Mode = "deepseek" | "tokenone";
type Cfg = {
  mode: Mode; presets: Record<Mode, string>;
  base_url: string; model: string; label: string; enabled: boolean; has_key: boolean; key_tail: string; updated_at: string | null; env_fallback: boolean;
};

const MODES: { k: Mode; title: string; sub: string; color: string; keyHint: string }[] = [
  { k: "deepseek", title: "DeepSeek 官网", sub: "在 DeepSeek 开放平台创建 API Key，直连官方接口", color: "#2F5FD0", keyHint: "DeepSeek 开放平台 → API Keys → 创建" },
  { k: "tokenone", title: "TokenOne 中转站", sub: "在 TokenOne 控制台创建令牌，一个 Key 可用多家模型", color: "#0891B2", keyHint: "TokenOne 控制台 → 令牌 → 添加令牌" },
];

export default function LlmConfig() {
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [f, setF] = useState({ mode: "deepseek" as Mode, base_url: "", api_key: "", model: "", enabled: true });
  const [models, setModels] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<"" | "models" | "test" | "save">("");
  const load = async () => {
    try {
      const r = await api<Cfg>("/api/admin/llm");
      setCfg(r);
      setF({ mode: r.mode, base_url: r.base_url || r.presets[r.mode] || "", api_key: "", model: r.model, enabled: r.enabled || !r.base_url });
      setModels(r.model ? [r.model] : []);
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  };
  useEffect(() => { load(); }, []);

  // 切换接入方式：地址换成该方式的预设，清空模型列表；回到已保存的方式时恢复原值
  const pickMode = (m: Mode) => {
    if (!cfg || m === f.mode) return;
    const back = m === cfg.mode && !!cfg.base_url;
    setF({ ...f, mode: m, base_url: back ? cfg.base_url : cfg.presets[m] || "", api_key: "", model: back ? cfg.model : "" });
    setModels(back && cfg.model ? [cfg.model] : []);
    setMsg(null);
  };
  const keySaved = !!cfg?.has_key && f.mode === cfg.mode;

  const run = async (action: "models" | "test" | "save") => {
    setBusy(action); setMsg(null);
    try {
      const label = MODES.find((x) => x.k === f.mode)?.title || "";
      const r = await api<{ ok: boolean; ms?: number; reply?: string; error?: string; models?: string[] }>("/api/admin/llm", { body: { action, label, ...f } });
      if (action === "models") {
        const list = r.models || [];
        setModels(list);
        // 已选的模型还在列表里就保留；否则优先挑一个 DeepSeek 对话模型
        if (!list.includes(f.model)) setF((x) => ({ ...x, model: list.find((m) => /deepseek.*(chat|flash|v4)/i.test(m)) || list[0] || "" }));
        setMsg({ ok: true, text: `已获取 ${list.length} 个可用模型，请在下面选择` });
      } else if (action === "test") setMsg(r.ok ? { ok: true, text: `连接成功，用时 ${((r.ms || 0) / 1000).toFixed(1)} 秒，模型回复：${r.reply || "（空）"}` } : { ok: false, text: `连接失败：${r.error}` });
      else { setMsg({ ok: true, text: "已保存，立即生效（小创、评委团、数字用户群等都改用这个模型）" }); load(); }
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } finally { setBusy(""); }
  };

  if (!cfg) return <Section>{msg ? msg.text : "加载中…"}</Section>;
  const cur = MODES.find((x) => x.k === f.mode)!;
  const preset = cfg.presets[f.mode];
  const canFetch = !!f.api_key.trim() || keySaved;
  return (
    <Section title="模型配置" extra={cfg.has_key ? <Tag color={cfg.enabled ? C.ok : C.warn}>{cfg.enabled ? "已启用" : "已停用"} · {MODES.find((x) => x.k === cfg.mode)?.title} · 密钥末 4 位 {cfg.key_tail}</Tag> : <Tag color={C.warn}>未配置</Tag>}>
      <Insight>平台默认的大模型：小创、评委团、数字用户群、AI 起草都用它。选接入方式 → 粘贴 API Key → 点“获取模型”选一个 → 测试连接 → 保存。学生或教师在账户中心绑定了自己的密钥时，优先用他们自己的。</Insight>

      <span style={lab}>① 接入方式</span>
      <div role="radiogroup" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))", gap: 10, marginBottom: 14 }}>
        {MODES.map((m) => {
          const on = f.mode === m.k;
          return (
            <button key={m.k} type="button" role="radio" aria-checked={on} onClick={() => pickMode(m.k)}
              style={{
                textAlign: "left", cursor: "pointer", fontFamily: "inherit", padding: "12px 14px", borderRadius: 14,
                border: `2px solid ${on ? m.color : "var(--line)"}`, background: on ? `color-mix(in srgb, ${m.color} 10%, #fff)` : "var(--card2)",
                boxShadow: on ? `0 0 0 3px color-mix(in srgb, ${m.color} 18%, transparent)` : "none", transition: "all .18s", color: "var(--ink)",
              }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 16, fontWeight: 800, color: on ? m.color : "var(--ink)" }}>
                <span style={{ width: 16, height: 16, borderRadius: "50%", border: `2px solid ${on ? m.color : "var(--line-strong)"}`, background: on ? `radial-gradient(circle, ${m.color} 45%, #fff 50%)` : "#fff" }} />
                {m.title}
              </div>
              <div style={{ fontSize: 13.5, color: "var(--mut)", marginTop: 4, lineHeight: 1.6 }}>{m.sub}</div>
            </button>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 12 }}>
        <label>
          <span style={lab}>② API Key{keySaved ? "（留空 = 沿用已保存的密钥）" : ""}　<span style={{ color: cur.color }}>获取：{cur.keyHint}</span></span>
          <input type="password" autoComplete="off" style={field} value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })} placeholder={keySaved ? `已保存，末 4 位 ${cfg.key_tail}` : "sk-…"} />
        </label>
        <label>
          <span style={lab}>接口地址{preset ? "（已由服务器预设，一般不用改）" : "（服务器未预设，请填写）"}</span>
          <input style={field} value={f.base_url} onChange={(e) => setF({ ...f, base_url: e.target.value })} placeholder="以 https:// 开头" />
        </label>
      </div>

      <div style={{ marginTop: 12 }}>
        <span style={lab}>③ 模型</span>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <Btn color={cur.color} disabled={!!busy || !canFetch} title={canFetch ? "向服务商获取这个 Key 能用的模型" : "先填写 API Key"} onClick={() => run("models")}>{busy === "models" ? "获取中…" : "🔄 获取模型"}</Btn>
          <div style={{ flex: "1 1 320px", minWidth: 0 }}>
            {models.length
              ? <ModelSelect value={f.model} onChange={(v) => setF({ ...f, model: v })} groups={[{ label: `${cur.title} · ${models.length} 个可用模型`, options: models.map((m) => ({ value: m, label: m })) }]} placeholder="选择模型…" accent={cur.color} />
              : <div style={{ fontSize: 14, color: "var(--mut)", padding: "9px 12px", border: "1px dashed var(--line-strong)", borderRadius: 10 }}>填好 API Key 后点左侧“获取模型”，这里会列出可选的模型</div>}
          </div>
        </div>
      </div>

      <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 14, fontSize: 15 }}>
        <input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> 启用（取消勾选后回退到服务器环境变量{cfg.env_fallback ? "里的模型" : "；环境变量也没配置时，评委团改用题库"}）
      </label>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
        <Btn ghost disabled={!!busy || !f.model} onClick={() => run("test")}>{busy === "test" ? "请稍候…" : "测试连接"}</Btn>
        <Btn disabled={!!busy || !f.model} onClick={() => run("save")}>{busy === "save" ? "保存中…" : "保存"}</Btn>
        {cfg.updated_at && <span style={{ fontSize: 14, color: "var(--mut)" }}>上次保存 {new Date(cfg.updated_at).toLocaleString("zh-CN", { hour12: false })}</span>}
      </div>
      {msg && <div role="status" style={{ marginTop: 10, fontSize: 15, fontWeight: 600, color: msg.ok ? "#15803D" : "#B91C1C" }}>{msg.text}</div>}
      <div style={{ marginTop: 12, fontSize: 14, color: "var(--mut)", lineHeight: 1.7 }}>提示：密钥只保存在学校服务器上，任何页面都不会显示完整密钥；切换接入方式后需重新填写对应服务商的 Key。用量按服务商计费；平台按积分限制每位学生的调用次数（账号管理里可调整积分）。</div>
    </Section>
  );
}
