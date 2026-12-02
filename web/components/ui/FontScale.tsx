"use client";
// 字号切换：默认“评审大字”（所有文字不小于 32px ≈ 24pt），学生在自己电脑上可切回标准字号；选择记在本机浏览器。
import { useEffect, useState } from "react";

export default function FontScale() {
  const [big, setBig] = useState(true);
  useEffect(() => { setBig(document.documentElement.classList.contains("big")); }, []);
  const toggle = () => {
    const next = !big;
    document.documentElement.classList.toggle("big", next);
    try { localStorage.setItem("ui-font", next ? "big" : "normal"); } catch { /* 忽略 */ }
    setBig(next);
  };
  return (
    <button onClick={toggle} className="no-print" title="切换字号" aria-label={big ? "切换到标准字号" : "切换到评审大字"}
      style={{ position: "fixed", right: 12, bottom: 12, zIndex: 50, fontSize: 32, fontWeight: 800, padding: "8px 18px", borderRadius: 999, border: "2px solid #1E3A8A", background: "#fff", color: "#1E3A8A", cursor: "pointer", fontFamily: "inherit", boxShadow: "0 4px 14px rgba(15,23,42,.18)" }}>
      {big ? "A 标准字号" : "A+ 评审大字"}
    </button>
  );
}
