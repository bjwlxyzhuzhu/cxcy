"use client";
// 课堂大屏 · 讲稿提示与进度：代替板书，把“老师现在讲什么、学生现在做什么、还剩几分钟、下一步是什么”投在大屏上。
// 开始上课后按已上课时间自动跟进环节；老师也可以点进度条或“上一步 / 下一步”手动切换（只存在本机浏览器，不入库、不计分）。
import { useEffect, useMemo, useState } from "react";
import { segmentsOf, segmentAt } from "@/lib/prompter";

const COLORS: Record<string, string> = { B: "#0891B2", O: "#2F5FD0", P: "#4F6BED", D: "#7C3AED", C: "#B45309", A: "#15803D", S: "#DB2777" };
const colorOf = (step: string) => COLORS[step.trim()[0]] || "#475569";

export default function PromptBoard({ unit, started, now, lessonId }: { unit: number; started: number; now: number; lessonId?: string }) {
  const segs = useMemo(() => segmentsOf(unit), [unit]);
  const key = `prompter:${lessonId || "preview"}:${unit}`;
  const [pin, setPin] = useState<number | null>(null);
  const [fold, setFold] = useState(false);
  useEffect(() => {
    try { const v = sessionStorage.getItem(key); setPin(v === null ? null : Number(v)); } catch { setPin(null); }
  }, [key]);
  const choose = (i: number | null) => {
    setPin(i);
    try { if (i === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, String(i)); } catch { /* 隐私模式下不记 */ }
  };
  if (!segs.length) return null;

  const minute = started && now ? (now - started) / 60000 : -1;
  const auto = minute >= 0 ? segmentAt(segs, minute) : 0;
  const cur = pin ?? auto;
  const s = segs[cur];
  const nx = segs[cur + 1];
  const total = segs[segs.length - 1].to || 1;
  const left = minute >= 0 && pin === null ? Math.max(0, s.to - minute) : null;
  const over = minute >= 0 && pin === null && minute > s.to && cur === segs.length - 1;
  const col = colorOf(s.step);

  const box: React.CSSProperties = { borderRadius: 18, background: "var(--glass)", border: "1px solid var(--line)", backdropFilter: "blur(18px) saturate(140%)", WebkitBackdropFilter: "blur(18px) saturate(140%)", marginTop: 12, overflow: "hidden" };
  const small: React.CSSProperties = { padding: "5px 12px", borderRadius: 9, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", fontSize: 14, cursor: "pointer", fontFamily: "inherit", fontWeight: 700 };

  return (
    <section style={{ ...box, borderTop: `4px solid ${col}` }} aria-label="讲稿提示与课堂进度">
      {/* 进度条：每段宽度按时长，点击可手动切到该环节 */}
      <div style={{ display: "flex", gap: 3, padding: "10px 12px 0" }}>
        {segs.map((g, i) => {
          const w = Math.max(3, g.to - g.from);
          const done = i < cur;
          const fill = i === cur && minute >= 0 && pin === null ? Math.min(1, Math.max(0, (minute - g.from) / Math.max(1, g.to - g.from))) : done ? 1 : 0;
          const c = colorOf(g.step);
          return (
            <button key={i} type="button" onClick={() => choose(i === auto && pin !== null ? null : i)} title={`${g.from}–${g.to} 分钟 · ${g.step}`}
              style={{ flex: w, minWidth: 0, position: "relative", height: 34, borderRadius: 8, cursor: "pointer", fontFamily: "inherit", padding: "0 6px",
                border: i === cur ? `2px solid ${c}` : "1px solid var(--line)", background: "var(--card2)", overflow: "hidden", textAlign: "left" }}>
              <span style={{ position: "absolute", inset: 0, width: `${fill * 100}%`, background: done ? `color-mix(in srgb, ${c} 38%, transparent)` : `color-mix(in srgb, ${c} 55%, transparent)` }} />
              <span style={{ position: "relative", fontSize: 13, fontWeight: i === cur ? 900 : 700, color: i === cur ? "var(--ink)" : "var(--mut)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", display: "block" }}>{g.step}</span>
            </button>
          );
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: "var(--mut)", padding: "2px 14px 0", fontFamily: "Consolas,monospace" }}>
        <span>0′</span><span>{total}′</span>
      </div>

      {!fold && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(170px,210px) minmax(0,1fr) minmax(220px,300px)", gap: 16, padding: "10px 16px 14px" }} className="pb-grid">
          {/* 当前环节 + 剩余时间 */}
          <div style={{ display: "grid", alignContent: "start", gap: 6 }}>
            <span style={{ fontSize: 13, color: "var(--mut)" }}>现在 · 第 {cur + 1}/{segs.length} 步 · {s.from}–{s.to}′</span>
            <b style={{ fontSize: 26, lineHeight: 1.2, color: col }}>{s.step}</b>
            {left !== null && (
              <span style={{ fontFamily: "Consolas,monospace", fontSize: 30, fontWeight: 900, color: over ? "#B91C1C" : left < 1 ? "#C2410C" : "var(--ink)" }}>
                {over ? "已超时" : `还剩 ${Math.floor(left)}:${String(Math.floor((left % 1) * 60)).padStart(2, "0")}`}
              </span>
            )}
            {minute < 0 && <span style={{ fontSize: 13.5, color: "var(--mut)" }}>未开始上课：可先点进度条预览各环节</span>}
            {pin !== null && minute >= 0 && <button type="button" onClick={() => choose(null)} style={{ ...small, justifySelf: "start" }}>⟲ 回到按时间</button>}
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" disabled={cur <= 0} onClick={() => choose(cur - 1)} style={small}>‹ 上一步</button>
              <button type="button" disabled={cur >= segs.length - 1} onClick={() => choose(cur + 1)} style={small}>下一步 ›</button>
            </div>
          </div>
          {/* 老师要讲的要点：大字，代替板书 */}
          <div style={{ display: "grid", alignContent: "start", gap: 8 }}>
            <span style={{ fontSize: 13.5, fontWeight: 800, color: col }}>🎤 本环节要点</span>
            <ol style={{ margin: 0, paddingLeft: 26, display: "grid", gap: 6 }}>
              {s.say.map((x, i) => <li key={i} style={{ fontSize: 21, lineHeight: 1.5, fontWeight: i === 0 ? 800 : 600, color: "var(--ink)" }}>{x}</li>)}
            </ol>
          </div>
          {/* 学生做什么 / 平台 / 导师 / 下一步 */}
          <div style={{ display: "grid", alignContent: "start", gap: 8, fontSize: 15, lineHeight: 1.6 }}>
            {s.student && <div><b style={{ color: "#0E7490" }}>🙋 学生：</b>{s.student}</div>}
            {s.machine && <div><b style={{ color: "#4F6BED" }}>🤖 平台：</b>{s.machine}</div>}
            {s.mentor && <div><b style={{ color: "#B45309" }}>🧑‍💼 导师：</b>{s.mentor}</div>}
            {nx && <div style={{ marginTop: 4, padding: "8px 10px", borderRadius: 10, background: "var(--card2)", color: "var(--mut)", fontSize: 14 }}>下一步 · {nx.from}′ <b style={{ color: "var(--ink)" }}>{nx.step}</b>{nx.say[0] ? `：${nx.say[0].slice(0, 40)}` : ""}</div>}
          </div>
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", padding: "0 12px 8px" }}>
        <button type="button" onClick={() => setFold(!fold)} style={{ ...small, fontSize: 12.5, padding: "3px 10px", fontWeight: 600 }}>{fold ? "展开讲稿提示" : "收起讲稿提示"}</button>
      </div>
      <style dangerouslySetInnerHTML={{ __html: "@media (max-width: 1000px){ .pb-grid{ grid-template-columns: minmax(0,1fr) !important; } }" }} />
    </section>
  );
}
