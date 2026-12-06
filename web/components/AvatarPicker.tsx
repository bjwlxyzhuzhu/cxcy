"use client";
// 头像选择：卡通 / 男生 / 女生 / 导师 四组预设，另可上传自己的图片（压缩到 256px，只存在本机浏览器）。
import { useState } from "react";
import { AVATAR_GROUPS, isImgAv, saveAv } from "@/lib/avatars";

export function AvatarFace({ v, size = 48 }: { v: string; size?: number }) {
  return (
    <span style={{ width: size, height: size, borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center", flex: "0 0 auto",
      fontSize: size * 0.56, background: "linear-gradient(135deg,#DCE6F5,#EEF2F8)", border: "2px solid #fff", boxShadow: "0 2px 8px rgba(15,23,42,.18)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {v ? (isImgAv(v) ? <img src={v} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : v) : "👤"}
    </span>
  );
}

export default function AvatarPicker({ value, onDone, role }: { value: string; onDone: () => void; role?: string | null }) {
  // 教师 / 管理员默认先看“导师”，学生先看“卡通”
  const [g, setG] = useState(role === "teacher" || role === "admin" ? "mentor" : "cartoon");
  const [err, setErr] = useState("");
  const pick = (v: string) => { saveAv(v); onDone(); };
  const upload = (f?: File) => {
    setErr("");
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) { setErr("请选择 PNG / JPG / WEBP 图片"); return; }
    const img = new Image();
    img.onload = () => {
      const s = 256, c = document.createElement("canvas"); c.width = s; c.height = s;
      const k = Math.min(img.width, img.height), ctx = c.getContext("2d")!;
      ctx.drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, s, s);
      URL.revokeObjectURL(img.src);
      pick(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => setErr("这张图片打不开，换一张试试");
    img.src = URL.createObjectURL(f);
  };
  const items = AVATAR_GROUPS.find((x) => x.key === g)?.items || [];
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 16, padding: 12, background: "linear-gradient(180deg,#F5F8FD,#fff)" }}>
      <div role="tablist" style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
        {AVATAR_GROUPS.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={g === x.key} onClick={() => setG(x.key)}
            style={{ padding: "6px 14px", borderRadius: 999, fontFamily: "inherit", fontSize: 14, fontWeight: 700, cursor: "pointer",
              border: g === x.key ? "1px solid transparent" : "1px solid var(--line)", color: g === x.key ? "#fff" : "#14213D",
              background: g === x.key ? "linear-gradient(120deg,#2F5FD0,#0891B2)" : "#fff" }}>{x.label}</button>
        ))}
        <label style={{ padding: "6px 14px", borderRadius: 999, fontSize: 14, fontWeight: 700, cursor: "pointer", border: "1px dashed #94A3B8", color: "#14213D", background: "#fff" }}>
          📷 上传图片
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" style={{ display: "none" }} onChange={(e) => upload(e.target.files?.[0])} />
        </label>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(58px,1fr))", gap: 8, maxHeight: 236, overflowY: "auto", padding: 2 }}>
        {items.map((v) => {
          const on = v === value;
          return (
            <button key={v} type="button" onClick={() => pick(v)} aria-label={on ? "当前头像" : "选这个头像"} aria-pressed={on}
              style={{ aspectRatio: "1", borderRadius: "50%", padding: 0, cursor: "pointer", display: "grid", placeItems: "center", overflow: "hidden",
                fontSize: 28, background: isImgAv(v) ? "#0B1A3A" : "#EEF2F8", transition: "transform .15s, box-shadow .15s",
                border: on ? "3px solid #2F5FD0" : "2px solid #fff", boxShadow: on ? "0 0 0 3px rgba(47,95,208,.25)" : "0 1px 4px rgba(15,23,42,.15)" }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.08)"; }} onMouseLeave={(e) => { e.currentTarget.style.transform = "none"; }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {isImgAv(v) ? <img src={v} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : v}
            </button>
          );
        })}
      </div>
      <div style={{ fontSize: 13, color: "#4A5670", marginTop: 8 }}>预设头像都是 AI 生成的虚拟形象；头像保存在本机浏览器，换电脑需重新选择。{err && <b style={{ color: "#B91C1C", marginLeft: 6 }}>{err}</b>}</div>
    </div>
  );
}
