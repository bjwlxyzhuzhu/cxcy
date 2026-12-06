"use client";
// 自定义下拉：浅色毛玻璃弹层，鼠标移动时有一块玻璃高亮滑到当前项（替代原生 <select>，原生弹层无法做滑动效果）。
// 弹层用 fixed 跟随按钮定位，规避模态框 overflow 裁切；空间不足自动上翻；外点/Esc 关闭。
import { useEffect, useRef, useState } from "react";

export type ModelOption = { value: string; label: string };
export type ModelGroup = { label: string; options: ModelOption[] };

export default function ModelSelect({
  value, onChange, groups, placeholder = "选择…", accent = "var(--cyan)",
}: { value: string; onChange: (v: string) => void; groups: ModelGroup[]; placeholder?: string; accent?: string }) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  // 滑动高亮：记录鼠标所在项的位置，玻璃块平滑移过去
  const [hl, setHl] = useState<{ top: number; height: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const grps = groups.filter((g) => g.options.length);
  const selected = grps.flatMap((g) => g.options).find((o) => o.value === value) || null;

  function toggle() {
    if (open) { setOpen(false); return; }
    setHl(null);
    if (btnRef.current) setRect(btnRef.current.getBoundingClientRect());
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDoc); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // 弹层定位：fixed 跟随按钮；下方空间不足则上翻
  const below = rect ? window.innerHeight - rect.bottom : 999;
  const up = !!rect && below < 300 && rect.top > below;
  const panelPos: React.CSSProperties = rect
    ? { position: "fixed", left: rect.left, width: rect.width, zIndex: 3000, ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }) }
    : {};

  return (
    <div ref={wrapRef} style={{ width: "100%" }}>
      <button ref={btnRef} type="button" onClick={toggle}
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "9px 11px", borderRadius: 10,
          border: `1px solid ${open ? accent : "var(--line)"}`, background: "var(--card2)",
          color: selected ? "var(--ink)" : "var(--mut)", fontSize: 14.5, fontFamily: "inherit", cursor: "pointer",
          textAlign: "left", outline: "none", boxShadow: open ? "0 0 0 3px rgba(34,211,238,.16)" : "none", transition: "border-color .15s",
        }}>
        <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{selected ? selected.label : placeholder}</span>
        <span style={{ color: accent, transform: open ? "rotate(180deg)" : "none", transition: "transform .15s", fontSize: 14.5 }}>▾</span>
      </button>
      {open && (
        <div onMouseLeave={() => setHl(null)} style={{
          ...panelPos, maxHeight: 300, overflowY: "auto", padding: 6, borderRadius: 14,
          border: "1px solid rgba(148,163,184,.45)", background: "rgba(255,255,255,.82)",
          backdropFilter: "blur(18px) saturate(1.4)", WebkitBackdropFilter: "blur(18px) saturate(1.4)",
          boxShadow: "0 18px 44px rgba(15,23,42,.28)", animation: "msIn .14s ease-out", colorScheme: "light",
        }}>
          <div style={{ position: "relative" }}>
            {hl && <div aria-hidden style={{
              position: "absolute", left: 0, right: 0, top: hl.top, height: hl.height, borderRadius: 9, pointerEvents: "none",
              background: "linear-gradient(120deg,rgba(79,107,237,.16),rgba(8,145,178,.14))", border: "1px solid rgba(79,107,237,.32)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.9), 0 4px 12px rgba(79,107,237,.14)", backdropFilter: "blur(6px)",
              transition: "top .18s cubic-bezier(.2,.8,.2,1), height .18s",
            }} />}
          {grps.map((g, gi) => (
            <div key={gi} style={{ marginTop: gi ? 4 : 0 }}>
              {g.label && <div style={{ fontSize: 13.5, fontWeight: 800, letterSpacing: ".5px", color: "#4A5670", padding: "6px 10px 4px" }}>{g.label}</div>}
              {g.options.map((o) => {
                const on = o.value === value;
                return (
                  <button key={o.value || "__none"} type="button" onClick={() => { onChange(o.value); setOpen(false); }}
                    onMouseEnter={(e) => setHl({ top: e.currentTarget.offsetTop, height: e.currentTarget.offsetHeight })}
                    style={{
                      position: "relative", width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", borderRadius: 9,
                      border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 14.5, textAlign: "left",
                      color: on ? "#fff" : "#14213D", background: on ? accent : "transparent", fontWeight: on ? 700 : 500,
                    }}>
                    <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.label}</span>
                    {on && <span style={{ fontSize: 15 }}>✓</span>}
                  </button>
                );
              })}
            </div>
          ))}
          </div>
          <style>{`@keyframes msIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:translateY(0)}}`}</style>
        </div>
      )}
    </div>
  );
}
