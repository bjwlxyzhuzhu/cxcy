"use client";
// 我的团队 · FDE 面板：任务书（需求方、场景、需求、验收标准、需求方证明）、项目本体图、作品综合体检、多元评价。
import { useCallback, useEffect, useState } from "react";
import { OntologyGraph, Checkup, EvalBoard, BriefView, BRIEF_STATUS, type GraphT, type CheckupT, type EvalT, type BriefT } from "./FdeParts";
import { Btn, api, field, lab } from "@/components/arena/ui";
import { compressImage } from "@/components/archive/shared";

type Data = { role: string; brief: BriefT; graph: GraphT; checkup: CheckupT; eval: EvalT };

export default function FdePanel({ projectId }: { projectId: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<"brief" | "graph" | "check" | "eval">("brief");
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
        <span style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>{T("brief", "项目任务书")}{T("graph", "项目本体图")}{T("check", "作品体检")}{T("eval", "多元评价")}</span>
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
      {tab === "check" && <Checkup ck={d.checkup} />}
      {tab === "eval" && <EvalBoard e={d.eval} />}
      {msg && <div style={{ marginTop: 8, fontSize: 14.5, color: msg.startsWith("✓") ? "#4ADE80" : "#F87171" }}>{msg}</div>}
    </div>
  );
}
