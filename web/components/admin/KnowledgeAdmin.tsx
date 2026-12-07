"use client";
import { useEffect, useState } from "react";

type Stats = { knowledge: number; embedded?: number; sources: { source: string; n: number }[]; cases: number; templates: number };
type CaseRow = { id: number; code: string; title: string; region: string | null; industry: string | null };
type TplRow = { id: number; name: string; category: string | null; ext: string | null; size_kb: number | null; file: string | null };

export default function KnowledgeAdmin() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [tpls, setTpls] = useState<TplRow[]>([]);
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(true);
  const [nt, setNt] = useState({ name: "", category: "计划书", ext: "docx", file: "" });

  async function loadStats() {
    const res = await fetch("/api/admin/knowledge?op=stats");
    const data = await res.json().catch(() => ({}));
    if (res.ok) setStats(data); else setMsg("✗ 统计失败：" + (data.error || res.status));
  }
  async function loadTables() {
    const res = await fetch("/api/admin/library", { cache: "no-store" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg("✗ 列表加载失败：" + (data.error || res.status)); return; }
    setCases((data.cases as CaseRow[]) || []); setTpls((data.templates as TplRow[]) || []);
  }
  /** 调管理端资料库接口，成功返回 null，失败返回错误文字 */
  async function libOp(body: Record<string, unknown>): Promise<string | null> {
    const res = await fetch("/api/admin/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.error || String(res.status);
  }
  async function loadAll() { setLoading(true); await Promise.all([loadStats(), loadTables()]); setLoading(false); }
  // 仅挂载时加载一次（loadAll 只触发 fetch+setState，无需进依赖）
  useEffect(() => { loadAll(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function delSource(source: string, n: number) {
    if (!window.confirm(`确定删除来源「${source}」的全部 ${n} 个知识块？不可撤销。`)) return;
    const res = await fetch("/api/admin/knowledge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "delete-source", source }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { setMsg(`✓ 已删除「${source}」${data.deleted} 块`); loadStats(); } else setMsg("✗ " + (data.error || res.status));
  }
  // 导入知识包：本机 node scripts/export-knowledge.mjs 导出的 JSON，按来源整体替换
  async function importPack(f: File | undefined) {
    if (!f) return;
    let rows: unknown[] = [];
    try { const j = JSON.parse(await f.text()); rows = Array.isArray(j) ? j : j.rows; } catch { setMsg("✗ 不是有效的知识包 JSON"); return; }
    if (!Array.isArray(rows) || !rows.length) { setMsg("✗ 知识包里没有知识块"); return; }
    const srcs = [...new Set(rows.map((r) => String((r as { source?: string }).source || "")).filter(Boolean))];
    if (!window.confirm(`导入 ${rows.length} 个知识块，来源：${srcs.join("、")}。
同名来源的旧知识块会被替换，确定？`)) return;
    setMsg("导入中…");
    const res = await fetch("/api/admin/knowledge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "import", rows }) });
    const data = await res.json().catch(() => ({}));
    if (res.ok) { setMsg(`✓ 已导入 ${data.imported} 块（${(data.sources || []).map((x: { source: string; n: number }) => `${x.source} ${x.n}`).join("，")}）`); loadStats(); }
    else setMsg("✗ " + (data.error || res.status));
  }
  async function delCase(c: CaseRow) {
    if (!window.confirm(`删除案例《${c.title}》？`)) return;
    const error = await libOp({ op: "delete-case", id: c.id });
    if (error) setMsg("✗ " + error); else { setCases((l) => l.filter((x) => x.id !== c.id)); setMsg("✓ 已删除案例"); loadStats(); }
  }
  async function delTpl(t: TplRow) {
    if (!window.confirm(`删除模板《${t.name}》？`)) return;
    const error = await libOp({ op: "delete-template", id: t.id });
    if (error) setMsg("✗ " + error); else { setTpls((l) => l.filter((x) => x.id !== t.id)); setMsg("✓ 已删除模板"); loadStats(); }
  }
  async function addTpl() {
    if (!nt.name.trim()) { setMsg("✗ 模板名必填"); return; }
    const res = await fetch("/api/admin/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "add-template", name: nt.name.trim(), category: nt.category, ext: nt.ext, file: nt.file || "" }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMsg("✗ " + (data.error || res.status)); else { setTpls((l) => [...l, data.template as TplRow]); setNt({ name: "", category: "计划书", ext: "docx", file: "" }); setMsg("✓ 已新增模板"); loadStats(); }
  }

  const card: React.CSSProperties = { flex: 1, minWidth: 140, border: "1px solid var(--line)", borderRadius: 14, background: "var(--card)", padding: "14px 16px" };
  const box: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 16, background: "var(--card2)", padding: 16, marginTop: 16 };
  const del: React.CSSProperties = { padding: "3px 9px", borderRadius: 8, border: "1px solid rgba(225,29,72,.4)", background: "transparent", color: `color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))`, fontSize: 14.5, cursor: "pointer", fontFamily: "inherit" };
  const inp: React.CSSProperties = { padding: "7px 10px", borderRadius: 9, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", fontSize: 14.5, outline: "none", fontFamily: "inherit" };

  if (loading) return <div style={{ padding: 30, textAlign: "center", color: "var(--mut)" }}>加载中…</div>;

  return (
    <div>
      {msg && <div style={{ fontSize: 14, marginBottom: 12, color: msg.startsWith("✓") ? "var(--cyan)" : `color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))` }}>{msg}</div>}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <div style={card}><div style={{ fontSize: 15, color: "var(--mut)" }}>知识块</div><div style={{ fontSize: 26, fontWeight: 800, color: "var(--cyan)" }}>{stats?.knowledge ?? "—"}</div>
          <div style={{ fontSize: 13, color: "var(--mut)" }}>{stats?.embedded ? `其中 ${stats.embedded} 块有向量` : "无向量：AI 助教按关键词检索"}</div></div>
        <div style={card}><div style={{ fontSize: 15, color: "var(--mut)" }}>案例</div><div style={{ fontSize: 26, fontWeight: 800 }}>{stats?.cases ?? "—"}</div></div>
        <div style={card}><div style={{ fontSize: 15, color: "var(--mut)" }}>模板</div><div style={{ fontSize: 26, fontWeight: 800 }}>{stats?.templates ?? "—"}</div></div>
      </div>

      <div style={box}>
        <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>知识库来源（按来源管理）</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {(stats?.sources || []).map((s) => (
            <div key={s.source} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14.5, padding: "5px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ flex: 1 }}>{s.source}</span>
              <span style={{ color: "var(--mut)", fontSize: 15 }}>{s.n} 块</span>
              <button onClick={() => delSource(s.source, s.n)} style={del}>删除该来源</button>
            </div>
          ))}
        </div>
        {(stats?.sources || []).length === 0 && <div style={{ fontSize: 14.5, color: "var(--mut)" }}>知识库是空的。</div>}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          <label style={{ padding: "7px 14px", borderRadius: 10, border: 0, background: "linear-gradient(120deg,#0891B2,#2F5FD0)", color: "#fff", fontWeight: 800, fontSize: 14.5, cursor: "pointer" }}>
            导入知识包（JSON）
            <input type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(e) => { importPack(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          <span style={{ fontSize: 14, color: "var(--mut)" }}>在本机课件入库后，于 web 目录运行 <code>node scripts/export-knowledge.mjs</code> 导出 data/知识库包_日期.json，再在这里上传；同名来源整体替换。</span>
        </div>
      </div>

      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <div style={{ ...box, flex: 1, minWidth: 300 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>案例（{cases.length}）</div>
          <div style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
            {cases.map((c) => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, padding: "4px 0" }}>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.title}</span>
                <button onClick={() => delCase(c)} style={del}>删</button>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 14.5, color: "var(--mut)", marginTop: 8 }}>※ 新增案例请用入库脚本（同时建向量）。</div>
        </div>

        <div style={{ ...box, flex: 1, minWidth: 300 }}>
          <div style={{ fontSize: 14, fontWeight: 800, marginBottom: 10 }}>模板（{tpls.length}）</div>
          <div style={{ maxHeight: 200, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4, marginBottom: 12 }}>
            {tpls.map((t) => (
              <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, padding: "4px 0" }}>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.name} <span style={{ color: "var(--mut)" }}>· {t.category}</span></span>
                <button onClick={() => delTpl(t)} style={del}>删</button>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <input placeholder="模板名" value={nt.name} onChange={(e) => setNt({ ...nt, name: e.target.value })} style={{ ...inp, flex: 1, minWidth: 120 }} />
            <input placeholder="类别" value={nt.category} onChange={(e) => setNt({ ...nt, category: e.target.value })} style={{ ...inp, width: 80 }} />
            <input placeholder="ext" value={nt.ext} onChange={(e) => setNt({ ...nt, ext: e.target.value })} style={{ ...inp, width: 64 }} />
            <input placeholder="文件URL(可选)" value={nt.file} onChange={(e) => setNt({ ...nt, file: e.target.value })} style={{ ...inp, width: 130 }} />
            <button onClick={addTpl} style={{ padding: "7px 14px", borderRadius: 9, border: "none", fontWeight: 700, fontSize: 14, color: "#fff", cursor: "pointer", background: "linear-gradient(120deg,var(--cyan),var(--violet))", fontFamily: "inherit" }}>新增</button>
          </div>
        </div>
      </div>
    </div>
  );
}
