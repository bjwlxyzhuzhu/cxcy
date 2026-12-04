"use client";
// 我的课表：上传学校课表截图 → 视觉模型识别成“星期 / 节次 / 周次 / 班级 / 教室” → 教师核对修改 → 保存成自己的课表，
// 并按“第 1 周周一”自动排出整学期的上课日程（第 n 次课在哪天）。截图只用于本次识别，不保存。
import { useCallback, useEffect, useMemo, useState } from "react";
import { WEEKDAYS, expandLessons, parseWeeks, type TtRow } from "@/lib/timetable";

type Term = { id: string; name: string; start_date: string; end_date: string };

const card: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 16, background: "var(--card)", padding: 18 };
const inp: React.CSSProperties = { padding: "7px 10px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", fontSize: 14.5, outline: "none", fontFamily: "inherit", minWidth: 0 };
const btn: React.CSSProperties = { padding: "8px 16px", borderRadius: 10, border: "none", fontWeight: 800, fontSize: 14.5, color: "#fff", cursor: "pointer", fontFamily: "inherit", background: "linear-gradient(120deg,var(--cyan),var(--violet))" };
const ghost: React.CSSProperties = { padding: "6px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", cursor: "pointer", fontFamily: "inherit", fontSize: 13.5 };
const HUES = ["#38D6FF", "#8B7BFF", "#3AD07A", "#FFB547", "#FF7AA8", "#5B8CFF", "#2DD4BF", "#F97316"];

/** 把截图压到长边 1800 像素以内的 JPEG，减小上传体积 */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const k = Math.min(1, 1800 / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    const g = cv.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
    return cv.toDataURL("image/jpeg", 0.9);
  } finally { URL.revokeObjectURL(url); }
}

export default function Timetable() {
  const [terms, setTerms] = useState<Term[]>([]);
  const [termId, setTermId] = useState("");
  const [rows, setRows] = useState<TtRow[]>([]);
  const [week1, setWeek1] = useState("");
  const [dirty, setDirty] = useState(false);
  const [shot, setShot] = useState("");
  const [busy, setBusy] = useState<"" | "read" | "save">("");
  const [msg, setMsg] = useState("");
  const [all, setAll] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async (tid?: string) => {
    const r = await fetch("/api/admin/timetable" + (tid ? `?term_id=${encodeURIComponent(tid)}` : ""));
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setMsg("✗ " + (j.error || r.status)); return; }
    setTerms(j.terms || []); setTermId(j.term?.id || ""); setRows(j.rows || []); setWeek1(j.week1 || ""); setDirty(false); setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function onFile(f: File | null | undefined) {
    if (!f) return;
    if (!/^image\//.test(f.type)) { setMsg("✗ 请选择图片（课表截图）"); return; }
    setMsg(""); setShot(await shrink(f));
  }
  useEffect(() => {
    const h = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f) onFile(f); };
    window.addEventListener("paste", h); return () => window.removeEventListener("paste", h);
  }, []);

  async function recognize() {
    if (!shot) return;
    setBusy("read"); setMsg("");
    const r = await fetch("/api/admin/timetable", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "recognize", image: shot }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) { setMsg("✗ " + (j.error || r.status)); return; }
    setRows(j.rows); setDirty(true);
    setMsg(`✓ 识别出 ${j.rows.length} 条上课时段，请逐条核对（不是本课程的行可以删掉），确认后点“保存为我的课表”。`);
  }
  async function save() {
    setBusy("save"); setMsg("");
    const r = await fetch("/api/admin/timetable", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "save", term_id: termId, week1, rows }) });
    const j = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) { setMsg("✗ " + (j.error || r.status)); return; }
    setMsg(`✓ 已保存 ${j.saved} 条，课表已更新`); setShot(""); await load(termId);
  }
  const set = (i: number, k: keyof TtRow, v: string | number) => { setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r))); setDirty(true); };
  const del = (i: number) => { setRows((rs) => rs.filter((_, j) => j !== i)); setDirty(true); };
  const add = () => { setRows((rs) => [...rs, { course: "创新创业基础", class: "", weekday: 1, period_start: 1, period_end: 2, weeks: "1-16", room: "" }]); setDirty(true); };

  const term = terms.find((t) => t.id === termId);
  const lessons = useMemo(() => (week1 ? expandLessons(rows, week1) : []), [rows, week1]);
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const nextIdx = lessons.findIndex((l) => l.date >= today);
  const maxP = Math.max(8, ...rows.map((r) => r.period_end));
  const hue = (course: string) => { const names = [...new Set(rows.map((r) => r.course))]; return HUES[Math.max(0, names.indexOf(course)) % HUES.length]; };
  const days = rows.some((r) => r.weekday > 5) ? 7 : 5;

  if (!loaded) return <div style={card}>{msg || "加载中…"}</div>;
  if (!term) return <div style={card}>还没有学期。请先在上方“学期与课程”里添加学期，再来建课表。</div>;

  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ ...card, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14.5 }}>学期
          <select value={termId} onChange={(e) => load(e.target.value)} style={inp}>
            {terms.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14.5 }}>第 1 周周一
          <input type="date" value={week1} onChange={(e) => { setWeek1(e.target.value); setDirty(true); }} style={inp} />
        </label>
        <span style={{ fontSize: 13.5, color: "var(--mut)" }}>按学校校历填写；上课日程从这一天起按周次推算。</span>
      </div>

      <div style={{ ...card, display: "grid", gap: 12 }}>
        <b style={{ fontSize: 16 }}>上传课表截图，自动识别</b>
        <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}
          style={{ display: "grid", placeItems: "center", gap: 6, minHeight: shot ? 0 : 120, padding: 14, borderRadius: 14, border: "1.5px dashed rgba(56,214,255,.45)", background: "rgba(56,214,255,.06)", cursor: "pointer", textAlign: "center" }}>
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ""; }} />
          {shot
            ? // eslint-disable-next-line @next/next/no-img-element
              <img src={shot} alt="待识别的课表截图" style={{ maxWidth: "100%", maxHeight: 260, borderRadius: 10 }} />
            : <><span style={{ fontSize: 15.5, fontWeight: 700 }}>点这里选择截图，或拖进来，也可以直接 Ctrl+V 粘贴</span>
              <span style={{ fontSize: 13.5, color: "var(--mut)" }}>教务系统里的个人课表截图即可；截图只用于本次识别，不保存，也不识别任何人的姓名</span></>}
        </label>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" style={{ ...btn, opacity: !shot || busy ? 0.5 : 1 }} disabled={!shot || !!busy} onClick={recognize}>{busy === "read" ? "识别中，约 10–30 秒…" : "识别课表"}</button>
          {shot && <button type="button" style={ghost} onClick={() => setShot("")}>换一张</button>}
          <button type="button" style={ghost} onClick={add}>＋ 手动加一行</button>
        </div>
      </div>

      {msg && <div style={{ fontSize: 14.5, color: msg.startsWith("✗") ? "#FFB4B4" : "#86EFAC" }}>{msg}</div>}

      <div style={{ ...card, display: "grid", gap: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <b style={{ fontSize: 16 }}>课表明细（{rows.length} 条）</b>
          {dirty && <span style={{ fontSize: 13, padding: "2px 10px", borderRadius: 999, background: "rgba(255,181,71,.18)", color: "#FFD08A" }}>有改动未保存</span>}
          <span style={{ flex: 1 }} />
          <button type="button" style={{ ...btn, opacity: busy || !dirty ? 0.5 : 1 }} disabled={!!busy || !dirty} onClick={save}>{busy === "save" ? "保存中…" : "保存为我的课表"}</button>
        </div>
        {rows.length === 0
          ? <div style={{ color: "var(--mut)", fontSize: 14.5 }}>还没有课表。上传截图识别，或手动加一行。</div>
          : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                <thead><tr style={{ color: "var(--mut)", textAlign: "left" }}>
                  {["课程", "班级", "星期", "节次", "周次", "教室", ""].map((h) => <th key={h} style={{ padding: "6px 6px", fontWeight: 600 }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {rows.map((r, i) => {
                    const bad = !parseWeeks(r.weeks).length;
                    return (
                      <tr key={i} style={{ borderTop: "1px solid var(--line)" }}>
                        <td style={{ padding: 6 }}><input value={r.course} onChange={(e) => set(i, "course", e.target.value)} style={{ ...inp, width: 150, borderLeft: `4px solid ${hue(r.course)}` }} /></td>
                        <td style={{ padding: 6 }}><input value={r.class} onChange={(e) => set(i, "class", e.target.value)} placeholder="如 物联网2401" style={{ ...inp, width: 140 }} /></td>
                        <td style={{ padding: 6 }}><select value={r.weekday} onChange={(e) => set(i, "weekday", Number(e.target.value))} style={inp}>{[1, 2, 3, 4, 5, 6, 7].map((d) => <option key={d} value={d}>{WEEKDAYS[d]}</option>)}</select></td>
                        <td style={{ padding: 6, whiteSpace: "nowrap" }}>
                          <input type="number" min={1} max={16} value={r.period_start} onChange={(e) => set(i, "period_start", Number(e.target.value))} style={{ ...inp, width: 56 }} /> –{" "}
                          <input type="number" min={1} max={16} value={r.period_end} onChange={(e) => set(i, "period_end", Number(e.target.value))} style={{ ...inp, width: 56 }} /> 节
                        </td>
                        <td style={{ padding: 6 }}><input value={r.weeks} onChange={(e) => set(i, "weeks", e.target.value)} title="如 1-16、1-8,10-16、2-16双" style={{ ...inp, width: 110, border: "1px solid " + (bad ? "#F87171" : "var(--line)") }} /></td>
                        <td style={{ padding: 6 }}><input value={r.room} onChange={(e) => set(i, "room", e.target.value)} style={{ ...inp, width: 110 }} /></td>
                        <td style={{ padding: 6 }}><button type="button" style={{ ...ghost, color: "#FCA5A5" }} onClick={() => del(i)} aria-label="删除这一行">删除</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
      </div>

      {rows.length > 0 && (
        <div style={{ ...card, display: "grid", gap: 10 }}>
          <b style={{ fontSize: 16 }}>周课表</b>
          <div style={{ overflowX: "auto" }}>
            <div style={{ display: "grid", gridTemplateColumns: `48px repeat(${days}, minmax(110px,1fr))`, gridTemplateRows: `32px repeat(${maxP}, 34px)`, gap: 3, minWidth: 48 + days * 113 }}>
              {Array.from({ length: days }, (_, d) => <div key={"h" + d} style={{ gridColumn: d + 2, gridRow: 1, textAlign: "center", fontWeight: 800, fontSize: 14, alignSelf: "center" }}>{WEEKDAYS[d + 1]}</div>)}
              {Array.from({ length: maxP }, (_, p) => (
                <div key={"p" + p} style={{ gridColumn: 1, gridRow: p + 2, fontSize: 12.5, color: "var(--mut)", display: "grid", placeItems: "center", borderRadius: 8, background: "rgba(255,255,255,.03)" }}>{p + 1}</div>
              ))}
              {Array.from({ length: maxP * days }, (_, k) => <div key={"c" + k} style={{ gridColumn: (k % days) + 2, gridRow: Math.floor(k / days) + 2, borderRadius: 8, background: "rgba(255,255,255,.03)" }} />)}
              {rows.filter((r) => r.weekday <= days).map((r, i) => (
                <div key={"r" + i} style={{ gridColumn: r.weekday + 1, gridRow: `${r.period_start + 1} / ${r.period_end + 2}`, borderRadius: 10, padding: "5px 8px", overflow: "hidden", fontSize: 12.5, lineHeight: 1.35,
                  background: `color-mix(in srgb, ${hue(r.course)} 26%, #121030)`, borderLeft: `4px solid ${hue(r.course)}`, color: "#EEF1FF" }}>
                  <b style={{ display: "block", fontSize: 13 }}>{r.course || "（未命名）"}</b>
                  {r.class}{r.room ? ` · ${r.room}` : ""}<br /><span style={{ opacity: 0.75 }}>{r.weeks} 周</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {lessons.length > 0 && (
        <div style={{ ...card, display: "grid", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
            <b style={{ fontSize: 16 }}>本学期上课日程</b>
            <span style={{ fontSize: 14, color: "var(--mut)" }}>共 {lessons.length} 次课{nextIdx >= 0 ? `，下一次是第 ${lessons[nextIdx].no} 次（${lessons[nextIdx].date}）` : "，本学期已上完"}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(230px,1fr))", gap: 8 }}>
            {(all ? lessons : lessons.slice(Math.max(0, nextIdx < 0 ? lessons.length - 8 : nextIdx), Math.max(0, nextIdx < 0 ? lessons.length - 8 : nextIdx) + 8)).map((l) => (
              <div key={l.no} style={{ padding: "8px 12px", borderRadius: 12, fontSize: 13.5, lineHeight: 1.5, border: "1px solid " + (l.no === lessons[nextIdx]?.no ? "rgba(56,214,255,.7)" : "var(--line)"),
                background: l.date < today ? "rgba(255,255,255,.02)" : `color-mix(in srgb, ${hue(l.course)} 14%, transparent)`, opacity: l.date < today ? 0.6 : 1 }}>
                <b>第 {l.no} 次</b> · {l.date.slice(5)} {WEEKDAYS[l.weekday]} 第 {l.period_start}–{l.period_end} 节
                <div style={{ color: "var(--mut)" }}>第 {l.week} 周 · {l.course}{l.class ? ` · ${l.class}` : ""}</div>
              </div>
            ))}
          </div>
          {lessons.length > 8 && <button type="button" style={{ ...ghost, justifySelf: "start" }} onClick={() => setAll(!all)}>{all ? "收起" : `展开全部 ${lessons.length} 次`}</button>}
        </div>
      )}
    </div>
  );
}
