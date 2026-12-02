"use client";
// 授课工作台（上课投屏）：虚拟教室席位 + 实时学情 + 本节课流程与打点 + 对局状态 + 功能坞。
// 屏幕上只出现席位号与虚拟头像，不出现学生姓名；所有数字来自数据库真实记录，每 8 秒刷新。
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import type { CampusTeam } from "@/components/campus/Campus3D";

// 3D 园区只在浏览器里加载（three.js 按需打包，其他页面不受影响）
const Campus3D = dynamic(() => import("@/components/campus/Campus3D"), { ssr: false, loading: () => <div style={{ padding: 40, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))` }}>正在加载园区…</div> });
import RadarChart from "../../apply/RadarChart";
import { api } from "@/components/arena/ui";
import { UNITS, LESSON_MARKS } from "@/lib/course";
import { SESSIONS, stageOf } from "@/lib/curriculum";

type Seat = { seat: number; avatar: number; online: boolean; hasProject: boolean; done: number; current: number; evidenceToday: number; aiToday: number; openCards: number; inArena: boolean };
type Mark = { key: string; label: string; at: string };
type Live = {
  classes: string[]; pick: string; seats: Seat[]; teams: CampusTeam[]; loners: number[]; stepDist: number[]; abilities: { key: string; label: string; avg: number }[];
  lesson: { id: string; class: string; unit_no: number; started_at: string; marks: Mark[] } | null;
  arena: { id: string; title: string; status: string; round: number; rounds: number; code: string; turns: number; evidence: number; verifying: number } | null;
  classroom: {
    no: number; title: string; type: string; stage: string; open: boolean; core: string; goals: string[];
    hook: { q: string; options: string[]; counts: number[] } | null;
    pre: { n: number; avg: number | null }; post: { n: number; avg: number | null };
    reflect: number; peer: number; judge: number; pdca: Record<string, number> | null;
  };
  summary: { size: number; online: number; withProject: number; projects: number; evidenceToday: number; aiToday: number; openCards: number };
};
const AV = ["🐼", "🐯", "🦊", "🐰", "🐻", "🐶", "🐱", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🦆", "🦉", "🦅", "🦄", "🐝"];
const panel: React.CSSProperties = { borderRadius: 14, background: "var(--card)", border: "1px solid var(--line)", padding: 14, boxShadow: "0 1px 2px rgba(15,23,42,.04),0 4px 14px rgba(15,23,42,.05)" };
const mmss = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

export default function LivePage() {
  const [d, setD] = useState<Live | null>(null);
  const [klass, setKlass] = useState("");
  const [unit, setUnit] = useState(1);
  const [err, setErr] = useState("");
  const [now, setNow] = useState(0); // 0 = 尚未挂载，避免服务端与浏览器时间不一致导致水合报错
  const [pickSeat, setPickSeat] = useState<Seat | null>(null);
  const [view, setView] = useState<"campus" | "seats">("campus");
  const [team, setTeam] = useState<string | null>(null);
  const [no3d, setNo3d] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<Live>(`/api/teacher/live?session=${unit}${klass ? `&class=${encodeURIComponent(klass)}` : ""}`);
      setD(r); setErr("");
      if (!klass && r.pick) setKlass(r.pick);
      if (r.lesson) setUnit(r.lesson.unit_no);
    } catch (e) { setErr((e as Error).message); }
  }, [klass, unit]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    try { await api("/api/teacher/live", { body }); await load(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }

  const ss = SESSIONS.find((x) => x.no === (d?.lesson?.unit_no || unit)) || SESSIONS[0];
  const sst = stageOf(ss.stage)!;
  const cr = d?.classroom;
  const marks = d?.lesson?.marks || [];
  const started = d?.lesson ? new Date(d.lesson.started_at).getTime() : 0;
  const cols = useMemo(() => Math.min(10, Math.max(4, Math.ceil(Math.sqrt((d?.seats.length || 1) * 1.6)))), [d?.seats.length]);
  const s = d?.summary;

  return (
    <div className="theme-hud" style={{ minHeight: "100vh", background: "var(--page)", color: "var(--ink)", padding: "12px 14px 96px", fontFamily: "inherit" }}>
      {/* 顶栏 */}
      <div style={{ ...panel, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 14px" }}>
        <Link href="/teacher" style={{ color: `color-mix(in srgb, #1E3A8A, #fff var(--lift, 0%))`, textDecoration: "none", fontSize: 14.5 }}>← 教师工作台</Link>
        <b style={{ fontSize: 18 }}>🏫 课堂大屏</b>
        <select value={klass} onChange={(e) => setKlass(e.target.value)} style={sel}>
          {(d?.classes || []).length === 0 && <option value="">（还没有班级，请先导入名单）</option>}
          {(d?.classes || []).map((c) => <option key={c} value={c} style={{ background: "var(--card)" }}>{c}</option>)}
        </select>
        <select value={unit} onChange={(e) => setUnit(Number(e.target.value))} disabled={!!d?.lesson} style={sel}>
          {SESSIONS.map((x) => <option key={x.no} value={x.no} style={{ background: "var(--card)" }}>第 {x.no} 次 · {x.type === "lab" ? "上机" : "理论"} · {x.title}{x.open ? "（公开课）" : ""}</option>)}
        </select>
        {d?.lesson
          ? <button disabled={busy} onClick={() => act({ action: "end", id: d.lesson!.id })} style={{ ...btn, background: "#B91C1C" }}>下课</button>
          : <button disabled={busy || !klass} onClick={() => act({ action: "start", class: klass, unit_no: unit })} style={{ ...btn, background: "linear-gradient(120deg,#0E7490,#6D28D9)", color: "#fff" }}>开始上课</button>}
        <span style={{ marginLeft: "auto", fontFamily: "monospace", fontSize: 22, fontWeight: 900, color: `color-mix(in srgb, #0369A1, #fff var(--lift, 0%))` }}>{now ? new Date(now).toLocaleTimeString("zh-CN", { hour12: false }) : "--:--:--"}</span>
        {d?.lesson && now > 0 && <span style={{ fontSize: 14.5, color: `color-mix(in srgb, #B45309, #fff var(--lift, 0%))` }}>已上课 {mmss(now - started)}</span>}
      </div>
      {err && <div style={{ color: `color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))`, margin: "8px 4px" }}>{err}</div>}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(200px,250px) minmax(0,1fr) minmax(230px,290px)", gap: 12, marginTop: 12 }} className="live-grid">
        {/* 左：班级概况与学情 */}
        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          <div style={panel}>
            <div style={ph}>班级概况</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 6, textAlign: "center" }}>
              {[["总人数", s?.size], ["今日在线", s?.online], ["有项目", s?.withProject]].map(([l, v]) => (
                <div key={l as string}><div style={{ fontSize: 22, fontWeight: 900, color: `color-mix(in srgb, #0369A1, #fff var(--lift, 0%))` }}>{v ?? "—"}</div><div style={{ fontSize: 13, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))` }}>{l}</div></div>
              ))}
            </div>
            <div style={{ height: 8, borderRadius: 4, background: "var(--card2)", marginTop: 8, overflow: "hidden" }}>
              <div style={{ width: `${s?.size ? (s.online / s.size) * 100 : 0}%`, height: "100%", background: "#15803D" }} />
            </div>
          </div>
          <div style={panel}>
            <div style={ph}>今日学情</div>
            {[["🤖 AI 使用次数", s?.aiToday, "#6D28D9"], ["📎 留下的学习证据", s?.evidenceToday, "#0E7490"], ["📮 待回应干预卡", s?.openCards, "#B45309"], ["📁 班级项目数", s?.projects, "#BE185D"]].map(([l, v, c]) => (
              <div key={l as string} style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, padding: "4px 0" }}><span>{l}</span><b style={{ color: c as string }}>{v ?? 0}</b></div>
            ))}
          </div>
          <div style={panel}>
            <div style={ph}>项目进度分布（完成步数）</div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 90 }}>
              {(d?.stepDist || Array(9).fill(0)).map((n, k) => {
                const max = Math.max(1, ...(d?.stepDist || [1]));
                return <div key={k} title={`完成 ${k} 步：${n} 个项目`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
                  <span style={{ fontSize: 10, color: "var(--ink)" }}>{n || ""}</span>
                  <div style={{ width: "100%", height: `${(n / max) * 70}%`, minHeight: n ? 4 : 1, borderRadius: 3, background: k === 0 ? "#475569" : UNITS[k - 1].color }} />
                  <span style={{ fontSize: 10, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))` }}>{k}</span>
                </div>;
              })}
            </div>
          </div>
        </div>

        {/* 中：班级园区（3D）/ 席位（2D） */}
        <div style={{ ...panel, padding: 0, overflow: "hidden", position: "relative", minHeight: 560, background: view === "campus" && !no3d ? "var(--card2)" : "linear-gradient(180deg,#dfe7f5 0%,#c9d5ea 38%,#aebcd8 100%)" }}>
          <div style={{ position: "absolute", top: 10, left: 10, zIndex: 5, display: "flex", gap: 4, background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, padding: 3 }}>
            {([["campus", "班级园区"], ["seats", "席位"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => { setView(k); setTeam(null); }} style={{ border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, fontWeight: 700, padding: "6px 14px", borderRadius: 8,
                background: view === k ? "#1E3A8A" : "transparent", color: view === k ? "#fff" : `color-mix(in srgb, #475569, #fff var(--lift, 0%))` }}>{l}</button>
            ))}
          </div>
          {view === "campus" && !no3d && d && (
            <>
              <Campus3D teams={d.teams || []} loners={(d.loners || []).length} selected={team} onPick={setTeam} onFail={() => setNo3d(true)} />
              <div style={{ position: "absolute", top: 10, right: 10, zIndex: 5, background: "var(--card)", border: "1px solid var(--line)", borderRadius: 10, padding: "8px 12px", fontSize: 13.5, color: `color-mix(in srgb, #475569, #fff var(--lift, 0%))`, lineHeight: 1.8 }}>
                <div><b style={{ color: "var(--ink)" }}>第 {ss.no} 次课 · {ss.title}</b></div>
                <div>名牌显示：{ss.type === "lab" ? "本节 PDCA 第几轮、走到哪一步" : "项目完成步数"}</div>
                <div><span style={{ color: `color-mix(in srgb, #16A34A, #fff var(--lift, 0%))` }}>●</span> 已完成的步 <span style={{ color: `color-mix(in srgb, #2563EB, #fff var(--lift, 0%))`, marginLeft: 8 }}>●</span> 当前步 <span style={{ color: `color-mix(in srgb, #EA580C, #fff var(--lift, 0%))`, marginLeft: 8 }}>◆</span> 有卡点</div>
                <div>小人在打字 = 今天有学习记录或 AI 使用 · 拖动旋转、滚轮缩放</div>
              </div>
              {(d.teams || []).length === 0 && <div style={{ position: "absolute", left: 0, right: 0, bottom: 60, textAlign: "center", color: `color-mix(in srgb, #475569, #fff var(--lift, 0%))`, zIndex: 5 }}>这个班级还没有项目团队。学生在“项目工作台”新建项目后，园区里会出现他们的平台。</div>}
              {team && (() => {
                const tm = (d.teams || []).find((x) => x.id === team);
                if (!tm) return null;
                return (
                  <div style={{ position: "absolute", left: 10, bottom: 10, zIndex: 6, width: "min(360px, calc(100% - 20px))", background: "var(--card)", border: "1px solid var(--line)", borderRadius: 14, padding: 16, boxShadow: "0 10px 30px rgba(15,23,42,.15)" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <b style={{ fontSize: 18, color: "var(--ink)" }}>{tm.name}</b>
                      <button onClick={() => setTeam(null)} style={{ marginLeft: "auto", border: "none", background: "none", fontSize: 20, cursor: "pointer", color: `color-mix(in srgb, #64748B, #fff var(--lift, 0%))` }} aria-label="关闭">×</button>
                    </div>
                    <div style={{ fontSize: 14.5, color: `color-mix(in srgb, #475569, #fff var(--lift, 0%))`, margin: "4px 0 10px" }}>席位 {tm.seats.join("、")} · 今日在线 {tm.online} 人</div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(8,1fr)", gap: 4 }}>
                      {UNITS.map((x, i) => (
                        <div key={x.no} title={x.title} style={{ textAlign: "center", fontSize: 13, padding: "5px 0", borderRadius: 6, fontWeight: 700,
                          background: tm.steps[i] === "done" ? "#16A34A" : i + 1 === tm.current ? "#1E3A8A" : "var(--card2)", color: tm.steps[i] === "done" || i + 1 === tm.current ? "#fff" : `color-mix(in srgb, #64748B, #fff var(--lift, 0%))` }}>{x.no}</div>
                      ))}
                    </div>
                    {tm.pdca && <div style={{ fontSize: 15, marginTop: 10, fontWeight: 700, color: `color-mix(in srgb, #6D28D9, #fff var(--lift, 0%))` }}>本节 PDCA：第 {tm.pdca.round} 轮 · {tm.pdca.phase === "done" ? "已完成" : `正在 ${tm.pdca.phase.toUpperCase()}`}</div>}
                    <div style={{ fontSize: 15, margin: "10px 0", color: tm.blockers ? `color-mix(in srgb, #C2410C, #fff var(--lift, 0%))` : `color-mix(in srgb, #15803D, #fff var(--lift, 0%))` }}>{tm.blockers ? `有 ${tm.blockers} 个卡点，需要引导` : tm.done >= 8 ? "已完成全部 8 步" : `正在第 ${tm.current} 步：${UNITS[tm.current - 1]?.title || ""}`}</div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <Link href={`/apply/ontology?project=${tm.id}`} style={{ ...btn, background: "#1E3A8A", textDecoration: "none" }}>看项目本体</Link>
                      <Link href="/teacher#panel" style={{ ...btn, background: "var(--card)", color: `color-mix(in srgb, #1E3A8A, #fff var(--lift, 0%))`, border: "1px solid var(--line)", textDecoration: "none" }}>起草干预卡</Link>
                    </div>
                  </div>
                );
              })()}
            </>
          )}
          {(view === "seats" || no3d) && <>
          {no3d && view === "campus" && <div style={{ position: "absolute", top: 12, right: 12, zIndex: 5, fontSize: 13.5, color: `color-mix(in srgb, #B45309, #fff var(--lift, 0%))`, background: "var(--card)", padding: "4px 10px", borderRadius: 8 }}>这台电脑不支持 3D，已显示席位图</div>}
          <div style={{ margin: "58px auto 0", width: "72%", borderRadius: 10, background: "#1f4d3a", border: "8px solid #6b4f2a", padding: "14px 18px", color: "#eafff3", boxShadow: "0 8px 24px rgba(0,0,0,.35)" }}>
            <div style={{ fontSize: 13.5, opacity: 0.8 }}>第 {ss.no} 次课 · {sst.icon} {sst.label} · {ss.type === "lab" ? "上机 · PDCA" : "理论 · BOPPPS"}</div>
            <div style={{ fontSize: 24, fontWeight: 900, margin: "2px 0" }}>{ss.title}</div>
            <div style={{ fontSize: 14 }}>{cr?.core}</div>
          </div>
          <div style={{ perspective: 900, padding: "18px 24px 28px" }}>
            <div style={{ transform: "rotateX(24deg)", transformOrigin: "50% 0%", display: "grid", gridTemplateColumns: `repeat(${cols},1fr)`, gap: 10 }}>
              {(d?.seats || []).map((st) => (
                <button key={st.seat} onClick={() => setPickSeat(st)} title={`席位 ${st.seat}`} style={{
                  position: "relative", border: "none", cursor: "pointer", fontFamily: "inherit", borderRadius: 10, padding: "6px 2px 4px",
                  background: st.online ? "linear-gradient(180deg,#ffffff,#e6eefc)" : "linear-gradient(180deg,#c3cde0,#aab6cf)",
                  boxShadow: st.inArena ? "0 0 0 2px #B45309, 0 6px 10px rgba(0,0,0,.25)" : "0 6px 10px rgba(0,0,0,.22)", opacity: st.online ? 1 : 0.7,
                }}>
                  <div style={{ fontSize: 26, lineHeight: 1, filter: st.online ? "none" : "grayscale(.8)" }}>{AV[st.avatar]}</div>
                  <div style={{ fontSize: 13, fontWeight: 800, color: "var(--ink)" }}>席位 {st.seat}</div>
                  <div style={{ display: "flex", gap: 1, justifyContent: "center", marginTop: 2 }}>
                    {UNITS.map((x) => <span key={x.no} style={{ width: 5, height: 5, borderRadius: 3, background: x.no <= st.done ? x.color : "rgba(30,41,59,.2)" }} />)}
                  </div>
                  {st.openCards > 0 && <span style={{ position: "absolute", top: -6, right: -4, fontSize: 13.5 }}>📮</span>}
                  {st.inArena && <span style={{ position: "absolute", top: -6, left: -4, fontSize: 13.5 }}>⚔️</span>}
                </button>
              ))}
            </div>
            {d && d.seats.length === 0 && <div style={{ textAlign: "center", color: `color-mix(in srgb, #334155, #fff var(--lift, 0%))`, marginTop: 40 }}>这个班级还没有学生。请到“管理后台 → 名单导入”导入学生名单。</div>}
          </div>
          <div style={{ position: "absolute", left: 12, bottom: 8, fontSize: 13, color: `color-mix(in srgb, #334155, #fff var(--lift, 0%))` }}>亮色 = 今日在线 · ⚔️ 在对局中 · 📮 有待回应的干预卡 · 圆点 = 项目已完成步数</div>
          </>}
        </div>

        {/* 右：本节课流程、打点、对局、五力 */}
        <div style={{ display: "grid", gap: 10, alignContent: "start" }}>
          {cr && <ClassroomPanel cr={cr} size={s?.size || 0} teams={(d?.teams || []).length} />}
          <div style={panel}>
            <div style={ph}>课堂实录打点 {d?.lesson ? "" : "（开始上课后可用）"}</div>
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
              {LESSON_MARKS.map((m) => (
                <button key={m.key} disabled={!d?.lesson || busy} onClick={() => act({ action: "mark", id: d!.lesson!.id, key: m.key })}
                  style={{ ...btn, padding: "5px 9px", fontSize: 13.5, background: m.color + "14", border: `1px solid ${m.color}`, color: m.color, opacity: d?.lesson ? 1 : 0.45 }}>{m.label}</button>
              ))}
            </div>
            <div style={{ marginTop: 8, display: "grid", gap: 3, maxHeight: 150, overflowY: "auto" }}>
              {marks.map((m, i) => (
                <div key={i} style={{ fontSize: 13.5, display: "flex", gap: 8 }}>
                  <span style={{ fontFamily: "monospace", color: `color-mix(in srgb, #0369A1, #fff var(--lift, 0%))` }}>{mmss(new Date(m.at).getTime() - started)}</span>
                  <span style={{ color: LESSON_MARKS.find((x) => x.key === m.key)?.color }}>■</span>{m.label}
                </div>
              ))}
            </div>
          </div>
          <div style={panel}>
            <div style={ph}>虚实对局</div>
            {d?.arena ? (
              <div style={{ fontSize: 14.5, lineHeight: 1.8 }}>
                <div><b>{d.arena.title}</b> · 第 {d.arena.round}/{d.arena.rounds} 轮</div>
                <div>对局码 <b style={{ fontFamily: "monospace", fontSize: 18, color: `color-mix(in srgb, #B45309, #fff var(--lift, 0%))` }}>{d.arena.code}</b></div>
                <div>交锋 {d.arena.turns} · 带证据回应 {d.arena.evidence} · 待确认 {d.arena.verifying}</div>
                <Link href={`/arena/screen?id=${d.arena.id}`} style={{ color: `color-mix(in srgb, #0369A1, #fff var(--lift, 0%))` }}>打开对局大屏 →</Link>
              </div>
            ) : <div style={{ fontSize: 14, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))` }}>本节课还没开局。<Link href="/arena/screen" style={{ color: `color-mix(in srgb, #0369A1, #fff var(--lift, 0%))` }}>去开局 →</Link></div>}
          </div>
          <div style={panel}>
            <div style={ph}>班级五力（各项目平均条数）</div>
            {d && d.abilities.length > 0
              ? <RadarChart size={220} accent="#15803D" axes={d.abilities.map((a) => ({ label: a.label, score: Math.min(100, a.avg * 10), max: 100 }))} valueText={(i) => `${d.abilities[i].avg}`} />
              : <div style={{ fontSize: 14, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))` }}>还没有项目数据</div>}
          </div>
        </div>
      </div>

      {/* 底部功能坞 */}
      <div style={{ position: "fixed", left: "50%", bottom: 12, transform: "translateX(-50%)", display: "flex", gap: 8, padding: "8px 12px", borderRadius: 18, background: "var(--card)", border: "1px solid var(--line)", boxShadow: "0 8px 24px rgba(15,23,42,.12)", zIndex: 20, flexWrap: "wrap", justifyContent: "center", maxWidth: "calc(100vw - 24px)" }}>
        {DOCK.map((x) => (
          <Link key={x.label} href={x.href} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, textDecoration: "none", color: "var(--ink)", fontSize: 13, width: 64 }}>
            <span style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 20, background: x.color }}>{x.icon}</span>{x.label}
          </Link>
        ))}
        <button onClick={() => { const el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.(); }}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, background: "none", border: "none", color: "var(--ink)", fontSize: 13, width: 64, cursor: "pointer", fontFamily: "inherit" }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, display: "grid", placeItems: "center", fontSize: 20, background: "#475569" }}>⛶</span>全屏
        </button>
      </div>

      {pickSeat && (
        <div onClick={() => setPickSeat(null)} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.35)", display: "grid", placeItems: "center", zIndex: 30 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ ...panel, width: 320, textAlign: "center", padding: 18 }}>
            <div style={{ fontSize: 46 }}>{AV[pickSeat.avatar]}</div>
            <b style={{ fontSize: 18 }}>席位 {pickSeat.seat}</b>
            <div style={{ fontSize: 14, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))`, marginBottom: 10 }}>{pickSeat.online ? "今日在线" : "今日未登录"}{pickSeat.inArena ? " · 在对局中" : ""}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 8, fontSize: 14.5, textAlign: "left" }}>
              <div>📁 项目：{pickSeat.hasProject ? `已完成 ${pickSeat.done}/8 步` : "还没加入项目"}</div>
              <div>🤖 今日 AI 使用：{pickSeat.aiToday}</div>
              <div>📎 今日学习证据：{pickSeat.evidenceToday}</div>
              <div>📮 待回应干预卡：{pickSeat.openCards}</div>
            </div>
            <div style={{ fontSize: 13.5, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))`, marginTop: 10 }}>计分只认证据：请在对局里确认现实验证，或在引导师面板给项目发干预卡。</div>
            <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 12 }}>
              <Link href="/teacher#panel" style={{ ...btn, textDecoration: "none", background: "#6D28D9", color: "#fff" }}>引导师面板</Link>
              <button onClick={() => setPickSeat(null)} style={{ ...btn, background: "#334155" }}>关闭</button>
            </div>
          </div>
        </div>
      )}
      <style>{`@media (max-width: 1000px){ .live-grid{ grid-template-columns: minmax(0,1fr) !important; } }`}</style>
    </div>
  );
}

const PH: [string, string, string][] = [["p", "P 计划", "#1D4ED8"], ["d", "D 执行", "#6D28D9"], ["c", "C 检查", "#B45309"], ["a", "A 处理", "#15803D"], ["done", "本轮完成", "#0E7490"], ["none", "未开始", "#94A3B8"]];

/** 本节课实时：导入选择分布、前测 vs 后测、PDCA 各步队伍数、同伴提问 / 评委质询 / 反思条数（只统计，不显示姓名） */
function ClassroomPanel({ cr, size, teams }: { cr: Live["classroom"]; size: number; teams: number }) {
  const hmax = Math.max(1, ...(cr.hook?.counts || [1]));
  return (
    <div style={{ ...panel, borderColor: cr.open ? "#EA580C" : "var(--line)", borderWidth: cr.open ? 2 : 1 }}>
      <div style={ph}>本节课实时{cr.open ? " · ★ 公开课" : ""}</div>
      {cr.hook && (
        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 13.5, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))`, marginBottom: 4 }}>导入：{cr.hook.q}</div>
          {cr.hook.options.map((o, k) => (
            <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, margin: "2px 0" }}>
              <b style={{ width: 14 }}>{"ABCDEF"[k]}</b>
              <div style={{ flex: 1, height: 12, background: "var(--card2)", borderRadius: 6, overflow: "hidden" }}><div style={{ width: `${(cr.hook!.counts[k] / hmax) * 100}%`, height: "100%", background: "#0891B2" }} /></div>
              <span style={{ width: 22, textAlign: "right" }}>{cr.hook!.counts[k]}</span>
            </div>
          ))}
        </div>
      )}
      {(cr.pre.n > 0 || cr.post.n > 0) && (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", height: 96, marginBottom: 8 }}>
          {[["前测", cr.pre, "#94A3B8"], ["后测", cr.post, "#1E3A8A"]].map(([l, v, col]) => {
            const x = v as { n: number; avg: number | null };
            return <div key={l as string} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
              <b style={{ fontSize: 16, color: col as string }}>{x.avg ?? "—"}</b>
              <div style={{ width: "60%", height: `${(x.avg || 0) * 0.6}%`, minHeight: 3, background: col as string, borderRadius: "6px 6px 0 0" }} />
              <span style={{ fontSize: 12.5, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))` }}>{l as string}（{x.n}/{size} 人）</span>
            </div>;
          })}
        </div>
      )}
      {cr.pdca && (
        <div style={{ marginBottom: 8 }}>
          <div style={{ fontSize: 13.5, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))`, marginBottom: 4 }}>PDCA：{teams} 支队伍走到哪一步</div>
          <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
            {PH.map(([k, l, col]) => <span key={k} style={{ fontSize: 12.5, padding: "3px 7px", borderRadius: 6, background: (cr.pdca![k] || 0) ? col : "var(--card2)", color: (cr.pdca![k] || 0) ? "#fff" : `color-mix(in srgb, #64748B, #fff var(--lift, 0%))`, fontWeight: 700 }}>{l} {cr.pdca![k] || 0}</span>)}
          </div>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 4, textAlign: "center" }}>
        {[["同伴提问", cr.peer], ["评委质询", cr.judge], ["反思", cr.reflect]].map(([l, v]) => <div key={l as string}><div style={{ fontSize: 20, fontWeight: 900, color: `color-mix(in srgb, #0369A1, #fff var(--lift, 0%))` }}>{v as number}</div><div style={{ fontSize: 12.5, color: `color-mix(in srgb, #5B6577, #fff var(--lift, 0%))` }}>{l as string}</div></div>)}
      </div>
    </div>
  );
}

const sel: React.CSSProperties = { padding: "7px 10px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", fontSize: 14.5 };
const btn: React.CSSProperties = { padding: "7px 14px", borderRadius: 10, border: "none", fontWeight: 800, fontSize: 14.5, color: "#fff", cursor: "pointer", fontFamily: "inherit" };
const ph: React.CSSProperties = { fontSize: 14.5, fontWeight: 800, marginBottom: 8, color: "var(--ink)" };
const DOCK = [
  { icon: "💫", label: "星环开场", href: "/teacher/ring", color: `color-mix(in srgb, #0891B2, #fff var(--lift, 0%))` },
  { icon: "🏆", label: "作品展台", href: "/teacher/showcase", color: "#7C3AED" },
  { icon: "⚔️", label: "开局对局", href: "/arena/screen", color: "#f59e0b" },
  { icon: "🧭", label: "引导师面板", href: "/teacher#panel", color: `color-mix(in srgb, #8b5cf6, #fff var(--lift, 0%))` },
  { icon: "📖", label: "课堂口径", href: "/apply/ontology?tab=glossary", color: `color-mix(in srgb, #0ea5e9, #fff var(--lift, 0%))` },
  { icon: "📘", label: "22 次课", href: "/course", color: "#22c55e" },
  { icon: "🧩", label: "本体拼图", href: "/teacher/ontology-game", color: `color-mix(in srgb, #10b981, #fff var(--lift, 0%))` },
  { icon: "📊", label: "成长报告", href: "/admin?tab=growth", color: `color-mix(in srgb, #ec4899, #fff var(--lift, 0%))` },
  { icon: "👥", label: "名单导入", href: "/admin", color: `color-mix(in srgb, #14b8a6, #fff var(--lift, 0%))` },
];
