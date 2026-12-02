"use client";
// 我的团队 · FDE 面板：任务书（需求方、场景、需求、验收标准、需求方证明）、项目本体图、作品综合体检、多元评价。
import { useCallback, useEffect, useState } from "react";
import { OntologyGraph, Checkup, EvalBoard, BriefView, BRIEF_STATUS, type GraphT, type CheckupT, type EvalT, type BriefT } from "./FdeParts";
import { Btn, api, field, lab } from "@/components/arena/ui";
import { compressImage } from "@/components/archive/shared";

type Data = { role: string; brief: BriefT; graph: GraphT; checkup: CheckupT; eval: EvalT };

export default function FdePanel({ projectId }: { projectId: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<"brief" | "graph" | "verify" | "check" | "eval">("brief");
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ client: "", scene: "", need: "", acceptance: "", proof: "" });
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    try { const r = await api<Data>(`/api/fde?project_id=${projectId}`); setD(r); if (r.brief) setF({ client: r.brief.client, scene: r.brief.scene, need: r.brief.need, acceptance: r.brief.acceptance.join("\n"), proof: "" }); } catch (e) { setMsg((e as Error).message); }
  }, [projectId]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    setMsg("");
    try { await api("/api/fde", { body: { action: "save", project_id: projectId, ...f, acceptance: f.acceptance.split(/\n+/).map((x) => x.trim()).filter(Boolean) } }); setEdit(false); setMsg("✓ 已保存"); load(); } catch (e) { setMsg((e as Error).message); }
  };
  const deliver = async () => { setMsg(""); try { await api("/api/fde", { body: { action: "deliver", project_id: projectId } }); setMsg("✓ 已标记交付，等待产业导师或老师验收"); load(); } catch (e) { setMsg((e as Error).message); } };
  if (!d) return null;
  const T = (k: typeof tab, l: string) => <Btn small ghost={tab !== k} onClick={() => setTab(k)}>{l}</Btn>;
  const member = d.role === "member";
  const st = d.brief ? BRIEF_STATUS[d.brief.status] : null;
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 14, padding: 14, marginBottom: 14, backdropFilter: "blur(8px)" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
        <b style={{ fontSize: 16 }}>FDE 真实项目</b>
        {st && <span style={{ fontSize: 13.5, fontWeight: 700, color: st.color }}>【{st.label}】</span>}
        <span style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>{T("brief", "项目任务书")}{T("graph", "项目本体图")}{T("verify", "本体验证")}{T("check", "作品体检")}{T("eval", "多元评价")}</span>
      </div>
      {tab === "brief" && (edit ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))", gap: 10 }}>
          <label><span style={lab}>需求方（写单位类型，如“本地钛材加工企业”，不写真实单位名）</span><input style={field} value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} /></label>
          <label><span style={lab}>业务场景</span><input style={field} value={f.scene} onChange={(e) => setF({ ...f, scene: e.target.value })} placeholder="如：夜班螺丝外观质检" /></label>
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>要解决的问题</span><textarea style={{ ...field, minHeight: 60 }} value={f.need} onChange={(e) => setF({ ...f, need: e.target.value })} /></label>
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>验收标准（一行一条，最好可量化）</span><textarea style={{ ...field, minHeight: 80 }} value={f.acceptance} onChange={(e) => setF({ ...f, acceptance: e.target.value })} placeholder={"如：识别 3 类常见缺陷，准确率不低于 90%\n质检员 3 分钟内学会使用"} /></label>
          <label><span style={lab}>需求方证明（盖章文件照片，仅老师审核可见，可选）</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { setF({ ...f, proof: await compressImage(file) }); } catch (x) { setMsg((x as Error).message); } }} /></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 8 }}><Btn onClick={save}>保存任务书</Btn><Btn ghost onClick={() => setEdit(false)}>取消</Btn></div>
        </div>
      ) : (
        <div>
          <BriefView b={d.brief} />
          {member && d.brief?.status !== "accepted" && <div style={{ display: "flex", gap: 8, marginTop: 10 }}><Btn small onClick={() => setEdit(true)}>{d.brief ? "修改任务书" : "填写任务书"}</Btn>{d.brief && d.brief.status !== "delivered" && <Btn small ghost onClick={deliver}>标记已交付</Btn>}</div>}
        </div>
      ))}
      {tab === "graph" && <OntologyGraph g={d.graph} />}
      {tab === "verify" && <OntoVerify projectId={projectId} />}
      {tab === "check" && <Checkup ck={d.checkup} />}
      {tab === "eval" && <EvalBoard e={d.eval} />}
      {msg && <div style={{ marginTop: 8, fontSize: 14.5, color: msg.startsWith("✓") ? "#4ADE80" : "#F87171" }}>{msg}</div>}
    </div>
  );
}

type Check = { question: string; coverage: number; answerable: boolean; advice?: string; certifiedHits?: number; terms?: { term: string; covered: boolean; hits: { id: string; label: string; title: string; certified: boolean }[] }[]; missing?: string[]; created_at?: string };
const STEPS = [
  ["① 起草", "AI 从访谈、资料中自动抽取对象和关系（项目本体页“上传资料 → AI 建本体”）"],
  ["② 认证", "团队逐条核对 AI 起草的对象，认证或驳回"],
  ["③ 验证", "用需求方 / 用户真正会问的问题检验本体答不答得上"],
  ["④ 沉淀", "答不上的词就是缺口：补对象、补证据，再认证"],
];
/** auto Ontology：起草 → 认证 → 验证 → 沉淀（方法借鉴 NVIDIA Auto Ontology，Apache-2.0） */
function OntoVerify({ projectId }: { projectId: string }) {
  const [q, setQ] = useState("");
  const [r, setR] = useState<Check | null>(null);
  const [hist, setHist] = useState<Check[]>([]);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => { try { setHist((await api<{ items: Check[] }>(`/api/fde/check?project_id=${projectId}`)).items); } catch { /* 忽略 */ } }, [projectId]);
  useEffect(() => { load(); }, [load]);
  const run = async () => { setMsg(""); try { setR(await api<Check>("/api/fde/check", { body: { project_id: projectId, question: q } })); load(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,200px),1fr))", gap: 6 }}>
        {STEPS.map(([a, b], i) => <div key={a} style={{ padding: 8, borderRadius: 8, background: "var(--card2)", border: `1.5px solid ${i === 2 ? "#0891B2" : "var(--line)"}` }}><b>{a}</b><div style={{ fontSize: 14, color: "var(--mut)" }}>{b}</div></div>)}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input style={{ ...field, flex: "1 1 320px" }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="写一个甲方 / 用户真会问的问题，如：夜班漏检率降低了多少？" />
        <Btn onClick={run}>检验本体</Btn>
      </div>
      {msg && <div style={{ color: "#B91C1C" }}>{msg}</div>}
      {r && (
        <div style={{ padding: 10, borderRadius: 8, background: "var(--card2)" }}>
          <div><b>覆盖率 {r.coverage}%</b>　<b style={{ color: r.answerable ? "#15803D" : "#B45309" }}>{r.answerable ? "能回答" : "还答不上"}</b>　<span style={{ color: "var(--mut)" }}>命中已认证对象 {r.certifiedHits} 个</span></div>
          <div style={{ margin: "6px 0" }}>{r.terms?.map((t) => <span key={t.term} style={{ display: "inline-block", margin: "2px 6px 2px 0", padding: "2px 10px", borderRadius: 999, border: `1.5px solid ${t.covered ? "#15803D" : "#B91C1C"}` }}>{t.covered ? "✓" : "✗"} {t.term}</span>)}</div>
          {r.terms?.filter((t) => t.covered).map((t) => <div key={t.term} style={{ fontSize: 14.5, color: "var(--mut)" }}>“{t.term}” → {t.hits.map((h) => `${h.label}「${h.title}」${h.certified ? "" : "（草稿）"}`).join("、")}</div>)}
          <div style={{ marginTop: 6 }}>💡 {r.advice}</div>
        </div>
      )}
      {hist.length > 0 && <div style={{ fontSize: 14.5 }}><b>检验记录</b>{hist.slice(0, 6).map((h, i) => <div key={i} style={{ color: "var(--mut)" }}>{h.answerable ? "✓" : "✗"} {h.question}（覆盖 {h.coverage}%{h.missing?.length ? `，缺：${h.missing.join("、")}` : ""}）</div>)}</div>}
      <div style={{ fontSize: 13, color: "var(--mut)" }}>规则匹配，仅作提示，不打分；方法借鉴 NVIDIA Auto Ontology（Apache-2.0）的“起草—专家认证—用问题验证—沉淀修正”。</div>
    </div>
  );
}
