"use client";
import { useCallback, useEffect, useState } from "react";

// 课堂大屏顶部的“演练 / 正式上课”条：默认演练，教师点“正式上课”后一键清除本班本次课的课堂数据（课前准备的数据保留）。
type Item = { label: string; n: number };
type State = { formal: null | { at: string; removed: number; backup: string }; items: Item[]; total: number; students: number; projects: number };

export default function FormalBar({ klass, unit, lessonOpen, onDone }: { klass: string; unit: number; lessonOpen: boolean; onDone: () => void }) {
  const [st, setSt] = useState<State | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async (): Promise<State | null> => {
    if (!klass) return null;
    const r = await fetch(`/api/teacher/formal?class=${encodeURIComponent(klass)}&session=${unit}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.ok) { setSt(j as State); return j as State; }
    setMsg("✗ " + (j.error || r.status)); return null;
  }, [klass, unit]);
  useEffect(() => { setMsg(""); load(); }, [load]);

  async function goFormal() {
    const cur = await load();
    const lines = (cur?.items || []).filter((x) => x.n > 0).map((x) => `· ${x.label}：${x.n} 条`).join("\n") || "· 目前没有演练数据";
    const ok = window.confirm(
      `切换为「正式上课」：第 ${unit} 次课 · ${klass}\n\n将清除本班这次课在演练中产生的课堂数据：\n${lines}\n\n` +
      `保留：账号名单、分组项目、作品链接、项目本体与已认证资料、导师链接、往期课次与对局。\n` +
      `删除前会自动备份。切换后这次课不再是演练，不能再清除。\n\n确定切换吗？`);
    if (!ok) return;
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/teacher/formal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ class: klass, session_no: unit, confirm: true }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg("✗ " + (j.error || r.status)); return; }
      setMsg(`✓ 已切换为正式上课，清除演练数据 ${j.removed} 条（已备份：${j.backup}）。现在点「开始上课」即可。`);
      await load(); onDone();
    } finally { setBusy(false); }
  }

  if (!klass || !st) return null;
  const formal = !!st.formal;
  const color = formal ? "#15803D" : "#B45309";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 8, padding: "8px 14px", borderRadius: 12,
      border: `1.5px solid ${color}`, background: formal ? "#F0FDF4" : "#FFFBEB", color: "#1F2937", fontSize: 14.5 }}>
      <b style={{ color, fontSize: 15.5 }}>{formal ? "● 正式上课" : "● 演练模式"}</b>
      {formal
        ? <span>第 {unit} 次课已于 {new Date(st.formal!.at).toLocaleString("zh-CN", { hour12: false })} 切换为正式上课，此后的数据都是正式课堂记录。</span>
        : <span>学生可以先熟悉环境，这次课产生的作答、同伴提问、点评都是练习数据（目前 {st.total} 条）。正式开讲前点右侧按钮清除，课前准备的数据不受影响。</span>}
      {!formal && (
        <button type="button" disabled={busy || lessonOpen} onClick={goFormal} title={lessonOpen ? "请先下课，再切换为正式上课" : ""}
          style={{ marginLeft: "auto", padding: "7px 16px", borderRadius: 10, border: 0, cursor: busy || lessonOpen ? "not-allowed" : "pointer", fontFamily: "inherit",
            fontWeight: 800, fontSize: 14.5, color: "#fff", background: lessonOpen ? "#94A3B8" : "linear-gradient(120deg,#B45309,#B91C1C)" }}>
          {busy ? "处理中…" : lessonOpen ? "先下课再切换正式" : "正式上课（清除演练数据）"}
        </button>
      )}
      {msg && <div style={{ width: "100%", color: msg.startsWith("✓") ? "#15803D" : "#B91C1C" }}>{msg}</div>}
    </div>
  );
}
