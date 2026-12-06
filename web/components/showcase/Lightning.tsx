"use client";
// 闪电路演：全部小组按组号轮讲（默认每组汇报 90 秒 + 换场 30 秒，自动计时、自动切下一组），台下同学同时在本次课页面给正在讲的组提问题。
// 全部讲完后“数据揭晓”：每组的同伴提问数、亲手试用数、问题最集中的类型，以及全班共性问题，供产业导师总评；
// 再由教师勾选 2–3 组进入“深度质询”（作品展台原有的 3 组并排 + 评委团质询 + 导师点评）。
// 只用已有的真实记录（同伴提问），不打分、不入库；计时进度存在本机浏览器，刷新不丢。
import { useEffect, useMemo, useRef, useState } from "react";

export type LItem = { id: string; name: string; work: { title: string; url: string } | null; peer: { total: number; tried: number; basis: Record<string, number>; highlights: string[]; questions: { q: string; basis: string }[] } };
type Run = { idx: number; phase: "idle" | "talk" | "gap" | "done"; until: number; paused: number };
const KEY = "lightning-run-v1";
const HUES = ["#0891B2", "#4F6BED", "#16A34A", "#D97706", "#DB2777", "#2563EB", "#0D9488", "#EA580C"];
const mono: React.CSSProperties = { fontFamily: "ui-monospace,Menlo,Consolas,monospace" };

function beep(times = 1) {
  try {
    const A = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new A();
    for (let i = 0; i < times; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      const t = ctx.currentTime + i * 0.28;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.start(t); o.stop(t + 0.24);
    }
    setTimeout(() => ctx.close(), 1200);
  } catch { /* 无声也不影响计时 */ }
}
const topBasis = (b: Record<string, number>) => Object.entries(b).sort((x, y) => y[1] - x[1])[0];

export default function Lightning({ items, klass, onDeepDive }: { items: LItem[]; klass: string; onDeepDive: (ids: string[]) => void }) {
  const [talk, setTalk] = useState(90);
  const [gap, setGap] = useState(30);
  const [run, setRun] = useState<Run>({ idx: 0, phase: "idle", until: 0, paused: 0 });
  const [now, setNow] = useState(0);
  const [pick, setPick] = useState<string[]>([]);
  const [reveal, setReveal] = useState(false);
  const warned = useRef("");

  // 恢复上次进度（同一班级）
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && s.klass === klass) { setRun(s.run); setTalk(s.talk || 90); setGap(s.gap ?? 30); setReveal(!!s.reveal); }
      else { setRun({ idx: 0, phase: "idle", until: 0, paused: 0 }); setReveal(false); }
    } catch { /* 忽略 */ }
  }, [klass]);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ klass, run, talk, gap, reveal })); } catch { /* 忽略 */ } }, [klass, run, talk, gap, reveal]);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);

  const n = items.length;
  const left = run.paused ? run.paused : Math.max(0, run.until - now);
  const sec = Math.ceil(left / 1000);

  // 自动推进：汇报结束 → 换场；换场结束 → 下一组；最后一组讲完 → 结束
  useEffect(() => {
    if (run.paused || !now) return;
    const tag = `${run.idx}-${run.phase}`;
    if (run.phase === "talk" && sec === 10 && warned.current !== tag) { warned.current = tag; beep(1); }
    if (left > 0) return;
    if (run.phase === "talk") {
      beep(2);
      if (run.idx >= n - 1) { setRun({ ...run, phase: "done", until: 0 }); setReveal(true); }
      else if (gap > 0) setRun({ ...run, phase: "gap", until: Date.now() + gap * 1000 });
      else setRun({ idx: run.idx + 1, phase: "talk", until: Date.now() + talk * 1000, paused: 0 });
    } else if (run.phase === "gap") setRun({ idx: run.idx + 1, phase: "talk", until: Date.now() + talk * 1000, paused: 0 });
  }, [left, sec, run, n, gap, talk, now]);

  const start = (idx: number) => { setReveal(false); setRun({ idx, phase: "talk", until: Date.now() + talk * 1000, paused: 0 }); };
  const pause = () => setRun(run.paused ? { ...run, until: Date.now() + run.paused, paused: 0 } : { ...run, paused: Math.max(1, run.until - Date.now()) });
  const next = () => (run.idx >= n - 1 ? (setRun({ ...run, phase: "done", until: 0, paused: 0 }), setReveal(true)) : start(run.idx + 1));

  const cur = items[run.idx];
  const all = useMemo(() => {
    const b: Record<string, number> = {};
    for (const it of items) for (const [k, v] of Object.entries(it.peer.basis)) b[k] = (b[k] || 0) + v;
    return Object.entries(b).sort((x, y) => y[1] - x[1]);
  }, [items]);
  const mostAsked = [...items].sort((a, b) => b.peer.total - a.peer.total)[0];
  const focused = [...items].filter((x) => x.peer.total >= 2).sort((a, b) => (topBasis(b.peer.basis)?.[1] || 0) / b.peer.total - (topBasis(a.peer.basis)?.[1] || 0) / a.peer.total)[0];
  const totalQ = items.reduce((s, x) => s + x.peer.total, 0), totalTried = items.reduce((s, x) => s + x.peer.tried, 0);

  if (!n) return <div style={{ fontSize: 17, color: "var(--mut)", padding: 30 }}>这个班级还没有项目。</div>;

  const box: React.CSSProperties = { borderRadius: 18, padding: 18, background: "var(--glass)", backdropFilter: "blur(18px)", border: "1px solid var(--line)" };
  const b = (bg: string, extra?: React.CSSProperties): React.CSSProperties => ({ fontSize: 15, fontWeight: 800, padding: "9px 16px", borderRadius: 12, border: bg === "none" ? "1px solid var(--line)" : "none", background: bg === "none" ? "var(--card2)" : bg, color: bg === "none" ? "var(--ink)" : "#fff", cursor: "pointer", fontFamily: "inherit", ...extra });

  return (
    <div style={{ display: "grid", gap: 14 }}>
      {/* 控制条 */}
      <div style={{ ...box, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: 12 }}>
        <b style={{ fontSize: 16 }}>⚡ 闪电路演 · {n} 组</b>
        <label style={{ fontSize: 14, color: "var(--mut)" }}>每组汇报
          <select value={talk} onChange={(e) => setTalk(Number(e.target.value))} style={sel}>{[60, 90, 120, 150, 180].map((s) => <option key={s} value={s}>{s >= 60 ? `${s / 60} 分钟` : s + " 秒"}</option>)}</select>
        </label>
        <label style={{ fontSize: 14, color: "var(--mut)" }}>换场
          <select value={gap} onChange={(e) => setGap(Number(e.target.value))} style={sel}>{[0, 15, 30, 45].map((s) => <option key={s} value={s}>{s} 秒</option>)}</select>
        </label>
        <span style={{ fontSize: 14, color: "var(--mut)" }}>全程约 {Math.ceil((n * talk + (n - 1) * gap) / 60)} 分钟</span>
        <span style={{ flex: 1 }} />
        {run.phase === "idle" || run.phase === "done"
          ? <button type="button" style={b("linear-gradient(120deg,#16A34A,#22D3EE)")} onClick={() => start(0)}>{run.phase === "done" ? "↺ 从第 1 组重来" : "▶ 开始路演"}</button>
          : <>
              <button type="button" style={b("none")} onClick={pause}>{run.paused ? "▶ 继续" : "⏸ 暂停"}</button>
              <button type="button" style={b("none")} onClick={next}>{run.idx >= n - 1 ? "结束路演" : "下一组 ⏭"}</button>
            </>}
        <button type="button" style={b(reveal ? "#B45309" : "#2F5FD0")} onClick={() => setReveal(!reveal)}>{reveal ? "回到路演" : "📊 数据揭晓"}</button>
      </div>

      {!reveal && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.6fr) minmax(260px,1fr)", gap: 14 }} className="lt-grid">
          {/* 当前小组 */}
          <div style={{ ...box, border: `2px solid ${run.phase === "talk" ? HUES[run.idx % 8] : "var(--line)"}`, display: "grid", gap: 12, alignContent: "start" }}>
            {run.phase === "idle" ? (
              <div style={{ fontSize: 22, lineHeight: 1.7, padding: "20px 4px" }}>
                <b>汇报四步（每组 {talk} 秒）</b>
                <ol style={{ margin: "8px 0 0", paddingLeft: 26, fontSize: 19 }}>
                  <li>用户问题：我们找到的真实证据</li><li>本体一张图：对象、关系、证据</li><li>一次证伪与修正：原来以为… 后来发现…</li><li>现场演示：作品做了什么</li>
                </ol>
                <div style={{ fontSize: 16, color: "var(--mut)", marginTop: 10 }}>台下同学：打开本次课页面 →“给同伴作品挑一个问题”，给正在讲的组提一个带依据的问题。</div>
              </div>
            ) : run.phase === "done" ? (
              <div style={{ fontSize: 24, padding: "30px 4px" }}>✓ {n} 组全部讲完，点“数据揭晓”看全班结果。</div>
            ) : cur && (
              <>
                <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
                  <span style={{ ...mono, fontSize: 18, color: HUES[run.idx % 8], fontWeight: 900 }}>{run.idx + 1} / {n}</span>
                  <b style={{ fontSize: 34 }}>{cur.name}</b>
                </div>
                {cur.work ? <div style={{ fontSize: 18 }}>🤖 {cur.work.title}{cur.work.url && <a href={cur.work.url} target="_blank" rel="noopener noreferrer" style={{ marginLeft: 10, color: "#0E7490", fontWeight: 700 }}>打开作品 ↗</a>}</div> : <div style={{ color: "var(--mut)" }}>还没有提交作品链接</div>}
                <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap" }}>
                  <div style={{ ...mono, fontSize: 120, lineHeight: 1, fontWeight: 900, color: run.phase === "gap" ? "#64748B" : sec <= 10 ? "#DC2626" : sec <= 30 ? "#D97706" : "#14213D" }}>
                    {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
                  </div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: run.phase === "gap" ? "#94A3B8" : HUES[run.idx % 8] }}>
                    {run.paused ? "已暂停" : run.phase === "gap" ? `换场 · 下一组：${items[run.idx + 1]?.name || ""}` : "汇报中"}
                  </div>
                </div>
                <div style={{ height: 10, borderRadius: 6, background: "var(--track)", overflow: "hidden" }}>
                  <div style={{ height: "100%", width: `${Math.min(100, (1 - left / ((run.phase === "gap" ? gap : talk) * 1000)) * 100)}%`, background: run.phase === "gap" ? "#64748B" : HUES[run.idx % 8], transition: "width .25s linear" }} />
                </div>
                <div style={{ display: "flex", gap: 28 }}>
                  {[["同伴提问", cur.peer.total], ["亲手试用", cur.peer.tried]].map(([l, v]) => <div key={l as string}><div style={{ fontSize: 14, color: "var(--mut)" }}>{l}</div><div style={{ ...mono, fontSize: 40, fontWeight: 900 }}>{v}</div></div>)}
                </div>
                {cur.peer.questions.length > 0 && <div style={{ fontSize: 17, lineHeight: 1.6 }}>{cur.peer.questions.slice(0, 3).map((q, k) => <div key={k}>❓ {q.q}</div>)}</div>}
              </>
            )}
          </div>
          {/* 出场顺序 */}
          <div style={{ ...box, display: "grid", gap: 6, alignContent: "start" }}>
            <b style={{ fontSize: 15, color: "var(--mut)" }}>出场顺序（点一组可直接切过去）</b>
            {items.map((it, i) => {
              const on = i === run.idx && (run.phase === "talk" || run.phase === "gap"), past = run.phase === "done" || i < run.idx;
              return (
                <button key={it.id} type="button" onClick={() => start(i)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "9px 12px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", textAlign: "left",
                  border: `1px solid ${on ? HUES[i % 8] : "var(--line)"}`, background: on ? `color-mix(in srgb, ${HUES[i % 8]} 22%, transparent)` : "var(--card2)", color: "var(--ink)", opacity: past && !on ? 0.55 : 1 }}>
                  <span style={{ ...mono, width: 22, color: HUES[i % 8], fontWeight: 900 }}>{i + 1}</span>
                  <span style={{ flex: 1, fontSize: 15, fontWeight: on ? 800 : 600 }}>{it.name}</span>
                  <span style={{ fontSize: 13, color: "var(--mut)" }}>{past && !on ? "✓" : ""} 问 {it.peer.total}</span>
                  {!it.work?.url && <span style={{ fontSize: 12.5, color: "#B91C1C", fontWeight: 800 }}>未交链接</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {reveal && (
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ ...box, display: "flex", gap: 28, flexWrap: "wrap", alignItems: "center" }}>
            {[["同伴提问", totalQ], ["亲手试用", totalTried], ["参与路演", n + " 组"]].map(([l, v]) => <div key={l as string}><div style={{ fontSize: 14, color: "var(--mut)" }}>{l}</div><div style={{ ...mono, fontSize: 40, fontWeight: 900 }}>{v}</div></div>)}
            <div style={{ flex: 1, minWidth: 280 }}>
              <div style={{ fontSize: 14, color: "var(--mut)", marginBottom: 6 }}>全班共性问题（供产业导师总评）</div>
              {all.length === 0 ? <div style={{ color: "var(--mut)" }}>还没有同伴提问</div> : all.slice(0, 4).map(([k, v], i) => (
                <div key={k} style={{ display: "flex", alignItems: "center", gap: 8, margin: "3px 0", fontSize: 15 }}>
                  <span style={{ width: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{k}</span>
                  <div style={{ flex: 1, height: 12, background: "var(--track)", borderRadius: 6 }}><div style={{ width: `${(v / all[0][1]) * 100}%`, height: "100%", borderRadius: 6, background: HUES[i] }} /></div>
                  <span style={{ ...mono, width: 28, textAlign: "right" }}>{v}</span>
                </div>
              ))}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 10 }}>
            {items.map((it, i) => {
              const tb = topBasis(it.peer.basis), on = pick.includes(it.id);
              return (
                <button key={it.id} type="button" onClick={() => setPick(on ? pick.filter((x) => x !== it.id) : [...pick, it.id].slice(-3))}
                  style={{ textAlign: "left", padding: 14, borderRadius: 16, cursor: "pointer", fontFamily: "inherit", color: "var(--ink)", display: "grid", gap: 6,
                    border: `2px solid ${on ? "#FACC15" : HUES[i % 8] + "66"}`, background: `color-mix(in srgb, ${HUES[i % 8]} 10%, #fff)` }}>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", minHeight: 22 }}>
                    {mostAsked?.id === it.id && it.peer.total > 0 && <span style={tag("#38D6FF")}>被问最多</span>}
                    {focused?.id === it.id && <span style={tag("#D97706")}>问题最集中</span>}
                    {on && <span style={tag("#FACC15")}>✓ 深挖</span>}
                  </div>
                  <b style={{ fontSize: 17 }}>{it.name}</b>
                  <div style={{ display: "flex", gap: 18, fontSize: 14, color: "var(--mut)" }}>
                    <span>提问 <b style={{ ...mono, fontSize: 22, color: "var(--ink)" }}>{it.peer.total}</b></span>
                    <span>试用 <b style={{ ...mono, fontSize: 22, color: "var(--ink)" }}>{it.peer.tried}</b></span>
                  </div>
                  <div style={{ fontSize: 14 }}>{tb ? <>最多被问：<b>{tb[0]}</b>（{tb[1]}）</> : <span style={{ color: "var(--mut)" }}>还没有同伴提问</span>}</div>
                  {it.peer.highlights[0] && <div style={{ fontSize: 13.5, color: "var(--mut)" }}>👍 {it.peer.highlights[0].slice(0, 40)}</div>}
                </button>
              );
            })}
          </div>
          <div style={{ ...box, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: 12 }}>
            <span style={{ fontSize: 15 }}>点上面的卡片选 2–3 组，进入深度质询（并排上屏 · 评委团质询 · 导师点评）。建议选“被问最多”和“问题最集中”的组。</span>
            <span style={{ flex: 1 }} />
            <button type="button" disabled={!pick.length} style={b("linear-gradient(120deg,#4F6BED,#38D6FF)", { opacity: pick.length ? 1 : 0.45 })} onClick={() => onDeepDive(pick)}>进入深度质询（{pick.length} 组）→</button>
          </div>
        </div>
      )}
      <style>{`@media (max-width: 1000px){ .lt-grid{ grid-template-columns: minmax(0,1fr) !important; } }`}</style>
    </div>
  );
}

const sel: React.CSSProperties = { marginLeft: 6, padding: "5px 8px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", fontFamily: "inherit", fontSize: 14 };
const tag = (c: string): React.CSSProperties => ({ fontSize: 12.5, fontWeight: 800, padding: "1px 8px", borderRadius: 999, background: c + "33", color: c, border: `1px solid ${c}88` });
