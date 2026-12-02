"use client";
// 产业导师点评页（免登录，凭教师生成的链接打开）：导师经腾讯会议远程参与课堂，在这里看各团队的作品、FDE 任务书、
// 项目本体图、平台体检与同学提问摘要，并留下点评与验收意见（作为第三方评价存证）。页面不出现学生姓名。
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { OntologyGraph, Checkup, BriefView, ReviewForm, type GraphT, type CheckupT, type BriefT } from "@/components/fde/FdeParts";

type Item = {
  id: string; name: string; members: number; work: { title: string; version: string; url: string; stage: string; note: string } | null;
  brief: BriefT; graph: GraphT; checkup: CheckupT; peer: { count: number; basis: Record<string, number>; questions: string[] };
  mine: { strengths: string; issues: string; suggestion: string; acceptance: string; created_at: string }[];
};
type Data = { alias: string; session: number; title: string; expires_at: string; items: Item[] };

export default function MentorPage() {
  const token = useParams<{ token: string }>().token;
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState(0);
  const [showGraph, setShowGraph] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch(`/api/mentor/${encodeURIComponent(token)}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) setErr(j.error || "链接无效"); else { setD(j); setErr(""); }
  }, [token]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);

  const wrap: React.CSSProperties = { minHeight: "100vh", background: "linear-gradient(160deg,#030712,#0B1730)", color: "#E2E8F0", fontFamily: "inherit", padding: "16px 18px 40px", ["--ink" as string]: "#F1F5F9", ["--mut" as string]: "#A9B6CC", ["--card2" as string]: "rgba(30,41,59,.7)", ["--line" as string]: "rgba(148,163,184,.3)", ["--line-strong" as string]: "rgba(148,163,184,.5)", ["--field" as string]: "rgba(2,6,23,.8)" };
  if (err) return <div style={{ ...wrap, display: "grid", placeItems: "center", fontSize: 18 }}>{err}</div>;
  if (!d) return <div style={wrap}>加载中…</div>;
  const it = d.items[sel];
  const panel: React.CSSProperties = { background: "rgba(2,6,23,.85)", border: "1px solid rgba(148,163,184,.25)", borderRadius: 8, padding: 14 };

  return (
    <div style={wrap}>
      <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 12 }}>
        <span style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", letterSpacing: 2, color: "#4ADE80", fontWeight: 800 }}>FDE 交付评审</span>
        <b style={{ fontSize: 22, color: "#fff" }}>欢迎您，{d.alias}</b>
        <span style={{ fontSize: 14.5, color: "#94A3B8" }}>第 {d.session} 次课 · {d.title} · 链接有效至 {new Date(d.expires_at).toLocaleString("zh-CN", { hour12: false })}</span>
      </div>
      <div style={{ ...panel, fontSize: 15, lineHeight: 1.75, marginBottom: 12 }}>
        各团队像前沿部署工程师（FDE）一样，为真实需求方做出了智能体作品。请您以<b>甲方 / 行业专家</b>的身份：先看作品与任务书，再结合平台体检和同学们的提问，留下<b>亮点、关键问题、改进建议</b>；如合适，可对照任务书给出验收意见。您的点评会作为第三方评价留存，屏幕上只显示“{d.alias}”。
      </div>
      {!d.items.length && <div style={panel}>这个班级还没有项目。</div>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {d.items.map((x, i) => (
          <button key={x.id} onClick={() => { setSel(i); setShowGraph(false); }} style={{ fontSize: 15, fontWeight: 700, padding: "8px 14px", borderRadius: 4, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${i === sel ? "#22D3EE" : "#334155"}`, background: i === sel ? "#0891B2" : "rgba(2,6,23,.7)", color: "#fff" }}>
            {x.name}{x.mine.length ? " ✓" : ""}
          </button>
        ))}
      </div>
      {it && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,420px),1fr))", gap: 12 }}>
          <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
            <div style={panel}>
              <b style={{ fontSize: 19, color: "#fff" }}>{it.name}</b><span style={{ color: "#94A3B8", marginLeft: 8 }}>{it.members} 人团队</span>
              {it.work ? (
                <div style={{ marginTop: 8, fontSize: 15 }}>🤖 {it.work.title} {it.work.version}{it.work.note ? ` · ${it.work.note.slice(0, 60)}` : ""}
                  {it.work.url && <div><a href={it.work.url} target="_blank" rel="noopener noreferrer" style={{ color: "#22D3EE", fontWeight: 800 }}>打开作品试用 ↗</a></div>}
                </div>
              ) : <div style={{ color: "#94A3B8", marginTop: 8 }}>还没有提交作品链接</div>}
            </div>
            <div style={panel}><b>FDE 项目任务书</b><div style={{ marginTop: 6 }}><BriefView b={it.brief} /></div></div>
            <div style={panel}>
              <b>同学们的提问（{it.peer.count} 条有效点评）</b>
              <div style={{ fontSize: 14.5, marginTop: 6 }}>{Object.entries(it.peer.basis).map(([k, v]) => <span key={k} style={{ marginRight: 10 }}>{k} × {v}</span>)}</div>
              {it.peer.questions.map((q, i) => <div key={i} style={{ fontSize: 14.5 }}>❓ {q}</div>)}
            </div>
          </div>
          <div style={{ display: "grid", gap: 12, alignContent: "start" }}>
            <div style={panel}><b>平台综合体检</b><Checkup ck={it.checkup} size={220} /></div>
            <div style={panel}>
              <div style={{ display: "flex", alignItems: "center" }}><b>项目本体图</b><button onClick={() => setShowGraph(!showGraph)} style={{ marginLeft: "auto", background: "none", border: "1px solid #334155", borderRadius: 4, color: "#E2E8F0", cursor: "pointer", padding: "2px 10px", fontFamily: "inherit" }}>{showGraph ? "收起" : "展开"}</button></div>
              {showGraph && <div style={{ marginTop: 8 }}><OntologyGraph g={it.graph} /></div>}
            </div>
            <div style={panel}>
              <b>您的点评</b>
              <div style={{ marginTop: 8 }}>
                <ReviewForm onSubmit={async (v) => {
                  const r = await fetch(`/api/mentor/${encodeURIComponent(token)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ project_id: it.id, ...v }) });
                  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "提交失败"); await load();
                }} />
              </div>
              {it.mine.map((m, i) => <div key={i} style={{ marginTop: 8, fontSize: 14, color: "#CBD5E1", borderTop: "1px solid #334155", paddingTop: 6 }}>{new Date(m.created_at).toLocaleTimeString("zh-CN", { hour12: false })} · {m.strengths && `👍 ${m.strengths} `}{m.issues && `❓ ${m.issues} `}{m.suggestion && `💡 ${m.suggestion}`}{m.acceptance !== "none" && `【${m.acceptance === "pass" ? "验收通过" : "需修改"}】`}</div>)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
