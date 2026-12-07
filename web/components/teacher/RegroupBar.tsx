"use client";
import { useCallback, useEffect, useState } from "react";

// 班级名单页上的“重新分组”：清空本班现有分组（组号 + 组员关系），学生重新自己选组、选身份。项目和学生录入的内容都保留。
type Pre = { projects: number; grouped: number; members: number; groups: { group_no: number; name: string }[] };

export default function RegroupBar({ klass }: { klass: string }) {
  const [pre, setPre] = useState<Pre | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    if (!klass) return;
    const r = await fetch(`/api/teacher/regroup?class=${encodeURIComponent(klass)}`, { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setPre(j as Pre); else setMsg("✗ " + (j.error || r.status));
  }, [klass]);
  useEffect(() => { setMsg(""); setPre(null); load(); }, [load]);

  async function go() {
    if (!pre) return;
    const list = pre.groups.map((g) => `· 第 ${g.group_no} 组「${g.name}」`).join("\n") || "· 目前没有已选组号的项目";
    const ok = window.confirm(
      `重新分组：${klass}\n\n将清空：\n${list}\n· 组员关系 ${pre.members} 条（含组员填的分工）\n\n` +
      `保留：全部 ${pre.projects} 个项目和里面的资料、组长身份、课堂作答、作品链接等学生录入的内容。\n` +
      `清空前自动备份。之后学生进入“我的项目”，自己选组、选“组长”或“组员”。\n\n确定重新分组吗？`);
    if (!ok) return;
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/teacher/regroup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ class: klass, confirm: true }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setMsg("✗ " + (j.error || r.status)); return; }
      setMsg(`✓ 已清空 ${j.groups} 个组号、${j.members} 条组员关系（已备份：${j.backup}）。请通知学生进入“我的项目”重新选组。`);
      await load();
    } finally { setBusy(false); }
  }

  if (!klass || !pre) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "10px 14px", borderRadius: 14, border: "1px solid var(--line)", background: "var(--card2)" }}>
      <b style={{ fontSize: 14.5 }}>🔀 分组</b>
      <span style={{ fontSize: 14, color: "var(--mut)" }}>
        本班已选组号 {pre.grouped} 组、组员 {pre.members} 人（共 {pre.projects} 个项目）。学生在“我的项目”里自己选组，并选择身份：组长或组员；组员可以自己填分工。
      </span>
      <button type="button" disabled={busy || (pre.grouped === 0 && pre.members === 0)} onClick={go}
        style={{ marginLeft: "auto", padding: "7px 14px", borderRadius: 10, border: 0, fontFamily: "inherit", fontWeight: 800, fontSize: 14, color: "#fff",
          cursor: busy ? "not-allowed" : "pointer", background: pre.grouped === 0 && pre.members === 0 ? "#94A3B8" : "linear-gradient(120deg,#B45309,#B91C1C)" }}>
        {busy ? "处理中…" : "重新分组（清空现有分组）"}
      </button>
      {msg && <div style={{ width: "100%", fontSize: 14, color: msg.startsWith("✓") ? "#15803D" : "#B91C1C" }}>{msg}</div>}
    </div>
  );
}
