"use client";
// AI 作品展台（教师投屏，全屏深色，背后是共享 3D 世界的夜景）：
//   选 3 个展示作品并排上屏 → 点“开始演示”计时 4 分钟 → 台下同学在本次课页面打开作品试用、挑问题（匿名实时汇总到这里）
//   → 演示结束点“评委团当众质询”，5 位角色的问题大字上屏，供全班讨论 → 下一个作品。
// 只显示项目名与作品信息，不显示学生姓名；所有数字来自真实记录，每 8 秒刷新。
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/components/arena/ui";
import { SESSIONS } from "@/lib/curriculum";
import { OntologyGraph, Checkup, EvalBoard, BriefView, ReviewForm, type GraphT, type CheckupT, type EvalT, type BriefT } from "@/components/fde/FdeParts";

type Item = {
  id: string; name: string; members: number; versions: number;
  work: { title: string; version: string; url: string; stage: string; status: string; note: string } | null;
  peer: { total: number; tried: number; basis: Record<string, number>; highlights: string[]; questions: { q: string; basis: string }[] };
  judge: { items: { role: string; label: string; icon: string; q: string }[]; source: string; note?: string } | null;
  brief: BriefT; graph: GraphT; checkup: CheckupT; eval: EvalT;
};
type Data = { classes: string[]; pick: string; session: number; title: string; items: Item[] };
const STAGE: Record<string, string> = { design: "设计中", develop: "开发中", deployed: "已部署", in_use: "应用中" };
const COLORS = ["#22D3EE", "#FBBF24", "#F472B6"];

export default function ShowcasePage() {
  const [d, setD] = useState<Data | null>(null);
  const [klass, setKlass] = useState("");
  const [no, setNo] = useState(20);
  const [pins, setPins] = useState<string[]>([]);
  const [live, setLive] = useState<{ id: string; until: number } | null>(null);
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => { try { setPins(JSON.parse(localStorage.getItem("showcase-pins") || "[]")); } catch { /* 忽略 */ } }, []);
  const savePins = (p: string[]) => { setPins(p); try { localStorage.setItem("showcase-pins", JSON.stringify(p)); } catch { /* 忽略 */ } };
  const load = useCallback(async () => {
    try { const r = await api<Data>(`/api/teacher/showcase?session=${no}${klass ? `&class=${encodeURIComponent(klass)}` : ""}`); setD(r); setErr(""); if (!klass && r.pick) setKlass(r.pick); }
    catch (e) { setErr((e as Error).message); }
  }, [klass, no]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const items = d?.items || [];
  const shown = (pins.length ? pins.map((id) => items.find((x) => x.id === id)).filter(Boolean) as Item[] : items.filter((x) => x.work).slice(0, 3));
  const rest = items.filter((x) => !shown.some((s) => s.id === x.id));
  const togglePin = (id: string) => savePins(pins.includes(id) ? pins.filter((x) => x !== id) : [...(pins.length ? pins : shown.map((s) => s.id)), id].slice(-3));
  const judge = async (id: string, refresh = false) => {
    setBusy(id); setErr("");
    try { await api("/api/teacher/showcase", { body: { project_id: id, session_no: no, refresh } }); await load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(""); }
  };
  const left = live && now ? Math.max(0, Math.round((live.until - now) / 1000)) : 0;

  return (
    <div style={{ position: "fixed", inset: 0, overflowY: "auto", background: "linear-gradient(180deg,rgba(255,255,255,.96),rgba(255,255,255,.96))", color: "#0F172A", fontFamily: "inherit", padding: "12px 16px 24px", ...HUDVARS }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <Link href="/teacher/live" style={{ color: "#334155", textDecoration: "none", fontSize: 14.5 }}>← 课堂大屏</Link>
        <span style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontWeight: 800, letterSpacing: 2 }}>AI</span>
        <b style={{ color: "#0E7490", fontSize: 20 }}>作品展台</b>
        <span style={{ fontSize: 14.5, color: "#334155" }}>第 {d?.session || no} 次课 · {d?.title}</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
          <select value={klass} onChange={(e) => setKlass(e.target.value)} style={sel}>{(d?.classes || []).map((k) => <option key={k} value={k}>{k}</option>)}</select>
          <select value={no} onChange={(e) => setNo(Number(e.target.value))} style={sel}>{SESSIONS.map((x) => <option key={x.no} value={x.no}>第 {x.no} 次 · {x.title}</option>)}</select>
          <button onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }} style={btn("#334155")}>全屏</button>
        </span>
      </div>
      {err && <div style={{ color: "#B91C1C", margin: "6px 0" }}>{err}</div>}
      <div style={{ margin: "10px 0 12px", fontSize: 15, color: "#1F2937" }}>台下同学：打开本次课页面 →“给同伴作品挑一个问题”→ 选作品 → 打开试用 → 勾选“我亲手试用过”→ 写下问题与最打动你的一点。</div>

      {!items.length && <div style={{ fontSize: 17, color: "#334155", padding: 30 }}>这个班级还没有项目。学生在“我的团队”新建项目、在成长档案提交作品后会出现在这里。</div>}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, Math.min(3, shown.length))}, minmax(0,1fr))`, gap: 14 }} className="sc-grid">
        {shown.map((it, i) => {
          const col = COLORS[i % 3], on = live?.id === it.id;
          const maxB = Math.max(1, ...Object.values(it.peer.basis));
          return (
            <div key={it.id} style={{ borderRadius: 6, padding: 16, background: "rgba(255,255,255,.96)", border: `2px solid ${on ? "#FACC15" : col + "66"}`, boxShadow: on ? "0 0 28px rgba(250,204,21,.45)" : "none", display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                <span style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontWeight: 900, color: col, fontSize: 20 }}>{String(i + 1).padStart(2, "0")}</span>
                <b style={{ fontSize: 22, color: "#0F172A" }}>{it.name}</b>
                <span style={{ fontSize: 14, color: "#334155" }}>{it.members} 人</span>
              </div>
              {it.work ? (
                <div style={{ fontSize: 16 }}>
                  🤖 <b>{it.work.title}</b> {it.work.version}　<span style={{ fontSize: 13.5, border: `1px solid ${col}`, color: col, padding: "1px 8px", borderRadius: 3 }}>{STAGE[it.work.stage] || it.work.stage}{it.work.status === "confirmed" ? " · 教师已确认" : ""}</span>
                  <div style={{ fontSize: 14, color: "#334155", marginTop: 2 }}>共 {it.versions} 个版本{it.work.note ? ` · 最新改动：${it.work.note.slice(0, 40)}` : ""}</div>
                  {it.work.url && <a href={it.work.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-block", marginTop: 6, color: "#0E7490", fontWeight: 700 }}>打开作品 ↗</a>}
                </div>
              ) : <div style={{ fontSize: 15, color: "#334155" }}>还没有提交作品链接</div>}
              <div style={{ display: "flex", gap: 18 }}>
                {[["同伴提问", it.peer.total], ["亲手试用", it.peer.tried]].map(([l, v]) => <div key={l as string}><div style={{ fontSize: 13, color: "#334155" }}>{l}</div><div style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontSize: 30, fontWeight: 900, color: "#0F172A" }}>{v}</div></div>)}
                <div style={{ marginLeft: "auto", textAlign: "right" }}>
                  {on ? <div style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontSize: 30, fontWeight: 900, color: left <= 30 ? "#B91C1C" : "#B45309" }}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</div> : null}
                  <button onClick={() => setLive(on ? null : { id: it.id, until: Date.now() + 4 * 60_000 })} style={btn(on ? "#B91C1C" : "#15803D")}>{on ? "结束演示" : "开始演示 4′"}</button>
                </div>
              </div>
              {Object.keys(it.peer.basis).length > 0 && (
                <div>
                  <div style={{ fontSize: 13.5, color: "#334155", marginBottom: 4 }}>同学挑的问题类型</div>
                  {Object.entries(it.peer.basis).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                    <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, margin: "2px 0" }}>
                      <span style={{ width: 120, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{k}</span>
                      <div style={{ flex: 1, height: 10, background: "rgba(148,163,184,.2)", borderRadius: 5 }}><div style={{ width: `${(v / maxB) * 100}%`, height: "100%", borderRadius: 5, background: col }} /></div>
                      <span style={{ width: 24, textAlign: "right" }}>{v}</span>
                    </div>
                  ))}
                </div>
              )}
              {it.peer.highlights.length > 0 && <div style={{ fontSize: 14.5 }}>{it.peer.highlights.slice(0, 3).map((h, k) => <div key={k}>👍 {h}</div>)}</div>}
              {it.peer.questions.length > 0 && (
                <div style={{ fontSize: 15, maxHeight: 130, overflowY: "auto", borderTop: "1px solid rgba(148,163,184,.25)", paddingTop: 6 }}>
                  {it.peer.questions.slice(0, 5).map((x, k) => <div key={k} style={{ margin: "3px 0" }}>❓ {x.q}</div>)}
                </div>
              )}
              <CardTabs it={it} onReview={async (v) => { await api("/api/teacher/showcase", { body: { action: "review", project_id: it.id, session_no: no, ...v } }); await load(); }} />
              <div style={{ marginTop: "auto" }}>
                {it.judge ? (
                  <div style={{ display: "grid", gap: 6 }}>
                    <div style={{ fontSize: 13.5, color: "#334155" }}>⚖️ 评委团当众质询（{it.judge.source === "ai" ? "模型生成" : "题库"}；只提问，不打分）<button onClick={() => judge(it.id, true)} disabled={busy === it.id} style={{ ...btn("transparent"), border: "1px solid #CBD5E1", padding: "2px 8px", fontSize: 12.5, marginLeft: 6 }}>换一组</button></div>
                    {it.judge.items.map((q) => <div key={q.role} style={{ fontSize: 16, lineHeight: 1.6, padding: "6px 10px", background: "#F1F5F9", borderLeft: `3px solid ${col}` }}><b>{q.icon} {q.label}：</b>{q.q}</div>)}
                  </div>
                ) : <button onClick={() => judge(it.id)} disabled={busy === it.id} style={{ ...btn("#6D28D9"), width: "100%", padding: "10px 0", fontSize: 16 }}>{busy === it.id ? "评委团思考中…" : "⚖️ 评委团当众质询"}</button>}
              </div>
            </div>
          );
        })}
      </div>

      {shown.length > 0 && (
        <div style={{ marginTop: 16, padding: 14, background: "rgba(255,255,255,.96)", border: "1px solid rgba(250,204,21,.35)", borderRadius: 6 }}>
          <b style={{ fontSize: 18, color: "#0F172A" }}>多元评价汇总</b><span style={{ fontSize: 14, color: "#334155", marginLeft: 8 }}>自评 · 同伴 · 教师 · 产业导师 · 平台，五方汇总（课末 S 环节上屏）</span>
          {shown.map((it, i) => <div key={it.id} style={{ marginTop: 10 }}><div style={{ fontWeight: 800, color: COLORS[i % 3], marginBottom: 4 }}>{String(i + 1).padStart(2, "0")} {it.name}</div><EvalBoard e={it.eval} /></div>)}
        </div>
      )}
      {d && <MentorLinks klass={klass} no={no} />}
      {items.length > 0 && (
        <div style={{ marginTop: 16, padding: 12, background: "rgba(255,255,255,.96)", border: "1px solid rgba(148,163,184,.25)", borderRadius: 6 }}>
          <div style={{ fontSize: 14.5, color: "#334155", marginBottom: 6 }}>选择上屏的作品（最多 3 个，点一下切换）</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {items.map((it) => { const on = shown.some((s) => s.id === it.id); return <button key={it.id} onClick={() => togglePin(it.id)} style={{ ...btn(on ? "#0891B2" : "transparent"), border: `1px solid ${on ? "#22D3EE" : "#CBD5E1"}` }}>{on ? "✓ " : ""}{it.name}{it.work ? "" : "（无作品）"}</button>; })}
          </div>
          {rest.length > 0 && <div style={{ fontSize: 13.5, color: "#334155", marginTop: 6 }}>未上屏：{rest.map((r) => r.name).join("、")}</div>}
        </div>
      )}
      <style>{`@media (max-width: 1000px){ .sc-grid{ grid-template-columns: minmax(0,1fr) !important; } }`}</style>
    </div>
  );
}

const sel: React.CSSProperties = { padding: "6px 8px", borderRadius: 3, border: "1px solid #94A3B8", background: "#fff", color: "#0F172A", fontFamily: "inherit", fontSize: 14, maxWidth: 260 };
const btn = (bg: string): React.CSSProperties => ({ fontSize: 14, fontWeight: 700, padding: "6px 12px", borderRadius: 3, cursor: "pointer", fontFamily: "inherit", border: bg === "transparent" ? "1px solid #94A3B8" : "none", background: bg, color: bg === "transparent" ? "#0F172A" : "#fff" });

const HUDVARS = { ["--ink" as string]: "#0F172A", ["--mut" as string]: "#334155", ["--card2" as string]: "#F1F5F9", ["--line" as string]: "#CBD5E1", ["--line-strong" as string]: "#94A3B8", ["--field" as string]: "#fff" } as React.CSSProperties;

/** 作品卡片里的四个页签：平台体检 / 本体图 / FDE 任务书 / 教师评价与代录导师点评 */
function CardTabs({ it, onReview }: { it: Item; onReview: (v: Record<string, string>) => Promise<void> }) {
  const [tab, setTab] = useState<"" | "check" | "graph" | "brief" | "review">("check");
  const T = (k: typeof tab, l: string) => <button onClick={() => setTab(tab === k ? "" : k)} style={{ fontSize: 13.5, fontWeight: 700, padding: "4px 10px", borderRadius: 3, cursor: "pointer", fontFamily: "inherit", border: `1px solid ${tab === k ? "#22D3EE" : "#CBD5E1"}`, background: tab === k ? "rgba(34,211,238,.18)" : "transparent", color: "#0F172A" }}>{l}</button>;
  return (
    <div>
      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{T("check", "平台体检")}{T("graph", "本体图")}{T("brief", "FDE 任务书")}{T("review", "评价 / 代录导师")}</div>
      <div style={{ marginTop: 8 }}>
        {tab === "check" && <Checkup ck={it.checkup} size={200} compact={false} />}
        {tab === "graph" && <OntologyGraph g={it.graph} height={200} />}
        {tab === "brief" && <BriefView b={it.brief} />}
        {tab === "review" && <ReviewForm showKind defaultAlias="任课教师" onSubmit={onReview} />}
      </div>
    </div>
  );
}

type Link_ = { id: string; token: string; class: string; session_no: number; alias: string; org: string; expires_at: string; disabled: number; reviews: number };
/** 产业导师点评链接：生成后把链接发到腾讯会议聊天框，导师免登录打开点评 */
function MentorLinks({ klass, no }: { klass: string; no: number }) {
  const [items, setItems] = useState<Link_[]>([]);
  const [f, setF] = useState({ alias: "产业导师 A", org: "", hours: 6 });
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => { try { setItems((await api<{ items: Link_[] }>("/api/teacher/mentor-links")).items); } catch { /* 忽略 */ } }, []);
  useEffect(() => { load(); }, [load]);
  const urlOf = (t: string) => `${window.location.origin}/mentor/${t}`;
  const create = async () => { setMsg(""); try { await api("/api/teacher/mentor-links", { body: { action: "create", class: klass, session_no: no, ...f } }); await load(); } catch (e) { setMsg((e as Error).message); } };
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(urlOf(t)); setMsg("已复制，可发到腾讯会议聊天框"); } catch { setMsg(urlOf(t)); } };
  const fs: React.CSSProperties = { padding: "6px 8px", borderRadius: 3, border: "1px solid #94A3B8", background: "#fff", color: "#0F172A", fontFamily: "inherit", fontSize: 14 };
  return (
    <div style={{ marginTop: 16, padding: 12, background: "rgba(255,255,255,.96)", border: "1px solid rgba(148,163,184,.25)", borderRadius: 6 }}>
      <b style={{ fontSize: 16, color: "#0F172A" }}>产业导师点评链接（腾讯会议远程参与）</b>
      <div style={{ fontSize: 13.5, color: "#334155", margin: "4px 0 8px" }}>导师免登录打开，只能看本班项目的作品、任务书、本体图、体检与同学提问，并提交点评与验收意见；屏幕上只显示称呼。单位只在这里可见，作为第三方佐证。</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <input style={{ ...fs, width: 130 }} value={f.alias} onChange={(e) => setF({ ...f, alias: e.target.value })} placeholder="显示称呼" />
        <input style={{ ...fs, width: 220 }} value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })} placeholder="导师单位（仅后台可见）" />
        <select style={fs} value={f.hours} onChange={(e) => setF({ ...f, hours: Number(e.target.value) })}>{[2, 6, 24, 72].map((h) => <option key={h} value={h}>{h} 小时有效</option>)}</select>
        <button onClick={create} disabled={!klass} style={{ fontSize: 14, fontWeight: 700, padding: "6px 12px", borderRadius: 3, border: "none", background: "#15803D", color: "#0F172A", cursor: "pointer", fontFamily: "inherit" }}>生成链接</button>
        {msg && <span style={{ fontSize: 13.5, color: "#B45309", wordBreak: "break-all" }}>{msg}</span>}
      </div>
      <div style={{ display: "grid", gap: 4, marginTop: 8 }}>
        {items.filter((x) => x.class === klass).map((x) => {
          const dead = !!x.disabled || x.expires_at < new Date().toISOString();
          return (
            <div key={x.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 14, opacity: dead ? 0.5 : 1 }}>
              <b>{x.alias}</b><span style={{ color: "#334155" }}>{x.org || "未填单位"} · 第 {x.session_no} 次课 · 点评 {x.reviews} 条 · {dead ? "已失效" : `有效至 ${new Date(x.expires_at).toLocaleString("zh-CN", { hour12: false })}`}</span>
              {!dead && <><button onClick={() => copy(x.token)} style={{ fontSize: 13, padding: "2px 8px", borderRadius: 3, border: "1px solid #CBD5E1", background: "transparent", color: "#0E7490", cursor: "pointer", fontFamily: "inherit" }}>复制链接</button>
                <button onClick={async () => { await api("/api/teacher/mentor-links", { body: { action: "disable", id: x.id } }); load(); }} style={{ fontSize: 13, padding: "2px 8px", borderRadius: 3, border: "1px solid #CBD5E1", background: "transparent", color: "#B91C1C", cursor: "pointer", fontFamily: "inherit" }}>停用</button></>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
