"use client";
// “本体驱动 · FDE 真实项目 · 师生机协同”共用界面组件：项目本体图、作品综合体检、多元评价汇总、FDE 任务书、评价表单。
// 颜色用 CSS 变量，深色 HUD 与浅色页面、导师页都能用。
import { useState } from "react";
import RadarChart from "@/app/apply/RadarChart";

export type GraphT = { types: { key: string; label: string }[]; nodes: { id: string; type: string; label: string; title: string; status: string; origin: string }[]; edges: { from: string; to: string; kind: string }[] };
export type Dim = { key: string; label: string; score: number | null; basis: string };
export type CheckupT = { dims: Dim[]; warnings: string[]; note: string };
export type Ext = { kind: string; alias: string; strengths: string; issues: string; suggestion: string; acceptance: string; created_at: string };
export type EvalT = { self: { members: number; reflections: string[]; declares: number }; peer: { count: number; avg: number | null; highlights: string[]; issues: string[] }; teacher: Ext[]; mentor: Ext[]; machine: CheckupT };
export type BriefT = { client: string; scene: string; need: string; acceptance: string[]; proof?: string; status: string; review_note: string; reviewed_by: string; reviewed_at: string | null } | null;

const TYPE_COLOR: Record<string, string> = { track_profile: "#0EA5E9", hmw: "#6366F1", task_brief: "#8B5CF6", product_version: "#EC4899", evidence: "#F59E0B", test_report: "#F97316", decision: "#10B981" };
const LINK_LABEL: Record<string, string> = { cites: "引用证据", results_from: "源于决策", addresses: "回应", implements: "实现" };
export const BRIEF_STATUS: Record<string, { label: string; color: string }> = { draft: { label: "未交付", color: "var(--mut)" }, delivered: { label: "已交付 · 待验收", color: "#B45309" }, accepted: { label: "验收通过", color: "#15803D" }, revise: { label: "验收需修改", color: "#B91C1C" } };

/** 项目本体图：7 类对象按“赛道 → 问题 → 任务书 → 版本 → 证据 / 测试 → 决策”排成列，关系连线 */
export function OntologyGraph({ g, height = 300 }: { g: GraphT; height?: number }) {
  const cols = g.types.filter((t) => g.nodes.some((n) => n.type === t.key));
  if (!g.nodes.length) return <div style={{ fontSize: 15, color: "var(--mut)", padding: 10 }}>本体还是空的：在“项目本体”上传访谈资料，AI 会自动抽取对象，团队逐条核对认证后出现在这里。</div>;
  const W = Math.max(640, cols.length * 150), colW = W / cols.length, boxW = colW - 22, boxH = 34;
  const maxRows = Math.max(...cols.map((t) => g.nodes.filter((n) => n.type === t.key).length));
  const H = Math.max(height, 46 + maxRows * (boxH + 10));
  const pos: Record<string, { x: number; y: number }> = {};
  cols.forEach((t, ci) => g.nodes.filter((n) => n.type === t.key).forEach((n, ri) => { pos[n.id] = { x: ci * colW + 11, y: 40 + ri * (boxH + 10) }; }));
  return (
    <div style={{ overflowX: "auto" }}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", minWidth: 560, height: "auto", display: "block" }} role="img" aria-label="项目本体图">
        {cols.map((t, ci) => <text key={t.key} x={ci * colW + colW / 2} y={20} textAnchor="middle" fontSize="14" fontWeight="700" style={{ fill: TYPE_COLOR[t.key] || "var(--ink)" }}>{t.label}</text>)}
        {g.edges.map((e, i) => {
          const a = pos[e.from], b = pos[e.to];
          if (!a || !b) return null;
          const [x1, y1, x2, y2] = a.x < b.x ? [a.x + boxW, a.y + boxH / 2, b.x, b.y + boxH / 2] : [a.x, a.y + boxH / 2, b.x + boxW, b.y + boxH / 2];
          return <g key={i}><path d={`M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`} fill="none" strokeWidth="1.6" style={{ stroke: "var(--mut)" }} opacity=".7"><title>{LINK_LABEL[e.kind] || e.kind}</title></path></g>;
        })}
        {g.nodes.map((n) => {
          const p = pos[n.id]; if (!p) return null;
          const col = TYPE_COLOR[n.type] || "#64748B", ok = n.status === "certified" || n.status === "confirmed";
          return (
            <g key={n.id}>
              <rect x={p.x} y={p.y} width={boxW} height={boxH} rx={8} fill={col} fillOpacity={ok ? 0.28 : 0.08} stroke={col} strokeWidth={ok ? 2 : 1.2} strokeDasharray={ok ? "" : "5 4"} />
              <text x={p.x + 8} y={p.y + 21} fontSize="12.5" style={{ fill: "var(--ink)" }}>{(n.origin === "ai" ? "🤖" : "") + (n.title.length > 11 ? n.title.slice(0, 11) + "…" : n.title || n.label)}</text>
              <title>{`${n.label}：${n.title}（${ok ? "已认证" : "草稿"}${n.origin === "ai" ? "，AI 起草" : ""}）`}</title>
            </g>
          );
        })}
      </svg>
      <div style={{ fontSize: 13, color: "var(--mut)", marginTop: 4 }}>实线框 = 团队核对认证过；虚线框 = 草稿；🤖 = AI 起草（auto Ontology）后由人判断；连线 = 引用证据、源于决策等关系</div>
    </div>
  );
}

/** 作品综合体检：雷达 + 每维依据 + 风险提示（指数由记录计算，不是成绩） */
export function Checkup({ ck, size = 230, compact = false }: { ck: CheckupT; size?: number; compact?: boolean }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: compact ? "1fr" : "repeat(auto-fit,minmax(min(100%,240px),1fr))", gap: 8, alignItems: "center" }}>
      <div style={{ display: "grid", placeItems: "center" }}>
        <RadarChart size={size} accent="#22D3EE" axes={ck.dims.map((d) => ({ label: d.label, score: d.score ?? 0, max: 100 }))} valueText={(i) => (ck.dims[i].score === null ? "—" : String(ck.dims[i].score))} />
      </div>
      {!compact && (
        <div style={{ display: "grid", gap: 4, fontSize: 14 }}>
          {ck.dims.map((d) => <div key={d.key}><b>{d.label} {d.score ?? "—"}</b><span style={{ color: "var(--mut)" }}>　{d.basis}</span></div>)}
          {ck.warnings.map((w) => <div key={w} style={{ color: "#C2410C" }}>⚠ {w}</div>)}
          <div style={{ fontSize: 12.5, color: "var(--mut)" }}>{ck.note}</div>
        </div>
      )}
    </div>
  );
}

const ACC = { pass: "验收通过", revise: "需修改后再验收", none: "" } as Record<string, string>;
/** 多元评价汇总：自评 / 同伴 / 教师 / 产业导师 / 平台 */
export function EvalBoard({ e }: { e: EvalT }) {
  const col = (title: string, color: string, body: React.ReactNode) => (
    <div style={{ borderRadius: 10, borderTop: `4px solid ${color}`, background: "var(--card2)", padding: 10, fontSize: 14, lineHeight: 1.65, minWidth: 0 }}>
      <b style={{ fontSize: 15 }}>{title}</b><div style={{ marginTop: 4 }}>{body}</div>
    </div>
  );
  const ext = (xs: Ext[]) => xs.length ? xs.slice(-2).map((x, i) => (
    <div key={i} style={{ marginBottom: 6 }}>
      <b>{x.alias}</b>{x.acceptance !== "none" && <span style={{ marginLeft: 6, color: x.acceptance === "pass" ? "#15803D" : "#B91C1C" }}>【{ACC[x.acceptance]}】</span>}
      {x.strengths && <div>👍 {x.strengths}</div>}{x.issues && <div>❓ {x.issues}</div>}{x.suggestion && <div>💡 {x.suggestion}</div>}
    </div>
  )) : <span style={{ color: "var(--mut)" }}>暂无</span>;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,200px),1fr))", gap: 8 }}>
      {col("🙋 自评", "#22D3EE", <>{e.self.reflections.length ? e.self.reflections.slice(0, 2).map((r, i) => <div key={i}>“{r}”</div>) : <span style={{ color: "var(--mut)" }}>还没有反思</span>}<div style={{ color: "var(--mut)" }}>AI 使用申报 {e.self.declares} 份</div></>)}
      {col("👥 同伴", "#A3E635", <>{e.peer.count ? <div>有效点评 {e.peer.count} 条，平均 {e.peer.avg} / 5</div> : <span style={{ color: "var(--mut)" }}>暂无</span>}{e.peer.highlights.map((h, i) => <div key={i}>👍 {h}</div>)}</>)}
      {col("👩‍🏫 教师", "#60A5FA", ext(e.teacher))}
      {col("🏭 产业导师", "#FBBF24", ext(e.mentor))}
      {col("🤖 平台体检", "#A78BFA", <>{e.machine.dims.map((d) => <div key={d.key}>{d.label}：{d.score ?? "—"}</div>)}</>)}
    </div>
  );
}

/** 评价表单：教师评价 / 代录导师点评 / 导师本人点评，可附验收意见 */
export function ReviewForm({ onSubmit, showKind = false, defaultAlias = "", busy = false }: { onSubmit: (v: { kind: string; alias: string; strengths: string; issues: string; suggestion: string; acceptance: string }) => Promise<void>; showKind?: boolean; defaultAlias?: string; busy?: boolean }) {
  const [v, setV] = useState({ kind: "teacher", alias: defaultAlias, strengths: "", issues: "", suggestion: "", acceptance: "none" });
  const [msg, setMsg] = useState("");
  const fs: React.CSSProperties = { width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--line-strong, #CBD5E1)", background: "var(--field, #fff)", color: "var(--ink)", fontFamily: "inherit", fontSize: 14.5 };
  const go = async () => { setMsg(""); try { await onSubmit(v); setV({ ...v, strengths: "", issues: "", suggestion: "", acceptance: "none" }); setMsg("✓ 已提交"); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {showKind && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 14.5 }}>
          <label><input type="radio" checked={v.kind === "teacher"} onChange={() => setV({ ...v, kind: "teacher", alias: "任课教师" })} /> 教师评价</label>
          <label><input type="radio" checked={v.kind === "mentor"} onChange={() => setV({ ...v, kind: "mentor", alias: "产业导师（代录）" })} /> 代录产业导师点评</label>
          <input style={{ ...fs, width: 160 }} value={v.alias} onChange={(e) => setV({ ...v, alias: e.target.value })} placeholder="显示名，如 产业导师 A" />
        </div>
      )}
      <input style={fs} value={v.strengths} onChange={(e) => setV({ ...v, strengths: e.target.value })} placeholder="亮点" />
      <input style={fs} value={v.issues} onChange={(e) => setV({ ...v, issues: e.target.value })} placeholder="关键问题" />
      <input style={fs} value={v.suggestion} onChange={(e) => setV({ ...v, suggestion: e.target.value })} placeholder="改进建议" />
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 14.5 }}>
        对照任务书验收：
        {(["none", "pass", "revise"] as const).map((k) => <label key={k}><input type="radio" checked={v.acceptance === k} onChange={() => setV({ ...v, acceptance: k })} /> {k === "none" ? "暂不验收" : ACC[k]}</label>)}
        <button disabled={busy} onClick={go} style={{ marginLeft: "auto", fontWeight: 800, fontSize: 14.5, padding: "8px 16px", borderRadius: 6, border: "none", cursor: "pointer", background: "#0891B2", color: "var(--ink)", fontFamily: "inherit" }}>提交评价</button>
      </div>
      {msg && <div style={{ fontSize: 14, color: msg.startsWith("✓") ? "#15803D" : "#B91C1C" }}>{msg}</div>}
    </div>
  );
}

/** FDE 项目任务书：查看 / 编辑（团队成员） */
export function BriefView({ b }: { b: BriefT }) {
  if (!b) return <div style={{ fontSize: 15, color: "var(--mut)" }}>还没有填写 FDE 项目任务书。</div>;
  const st = BRIEF_STATUS[b.status] || BRIEF_STATUS.draft;
  return (
    <div style={{ fontSize: 14.5, lineHeight: 1.75 }}>
      <div><b>需求方：</b>{b.client}　<span style={{ color: st.color, fontWeight: 700 }}>【{st.label}】</span></div>
      {b.scene && <div><b>场景：</b>{b.scene}</div>}
      <div><b>要解决的问题：</b>{b.need}</div>
      {b.acceptance.length > 0 && <div><b>验收标准：</b>{b.acceptance.map((a, i) => <div key={i}>☐ {a}</div>)}</div>}
      {b.reviewed_by && <div style={{ color: "var(--mut)" }}>验收：{b.reviewed_by}{b.review_note ? ` · ${b.review_note}` : ""}</div>}
    </div>
  );
}
