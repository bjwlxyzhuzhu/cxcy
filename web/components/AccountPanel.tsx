"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AvatarPicker, { AvatarFace } from "./AvatarPicker";
import { AV_EVENT, readAv } from "@/lib/avatars";

type Profile = {
  name?: string | null;
  studentNo?: string | null;
  role?: string | null;
  credits?: number | null;
};
type Usage = { action: string; cost: number; created_at: string };

const ACTION_LABEL: Record<string, string> = {
  chat: "对话", topic: "选题", text: "文本生成", ppt: "PPT", image: "配图", defense: "答辩", data: "数据分析",
};


export default function AccountPanel({
  open,
  onClose,
  profile,
}: {
  open: boolean;
  onClose: () => void;
  profile: Profile;
}) {
  const router = useRouter();
  // 模型 API Key 统一由管理员在后台“模型配置”里设置，账户中心不再单独配置
  const [tab, setTab] = useState<"account" | "bill">("account");
  const [av, setAv] = useState("");
  const [picking, setPicking] = useState(false);
  const [usage, setUsage] = useState<Usage[]>([]);
  const [pwd, setPwd] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setAv(readAv());
    const on = (e: Event) => setAv((e as CustomEvent<string>).detail || "");
    window.addEventListener(AV_EVENT, on);
    return () => window.removeEventListener(AV_EVENT, on);
  }, []);

  useEffect(() => {
    if (!open) return;
    setMsg(""); setPicking(false);
    fetch("/api/me/usage", { cache: "no-store" })
      .then((r) => r.json())
      .then(({ items }) => setUsage((items as Usage[]) || []))
      .catch(() => setUsage([]));
  }, [open]);

  if (!open) return null;

  async function changePwd() {
    if (pwd.length < 6) { setMsg("密码至少 6 位"); return; }
    setBusy(true); setMsg("");
    const res = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pwd }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(!res.ok ? "改密失败：" + (data.error || res.status) : "密码已修改 ✓（其他设备需重新登录）");
    if (res.ok) setPwd("");
  }
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    onClose();
    router.push("/");
    router.refresh();
  }

  const totalCost = usage.reduce((s, u) => s + (u.cost || 0), 0);
  const inputCss: React.CSSProperties = {
    width: "100%", padding: "9px 11px", borderRadius: 10, border: "1px solid var(--line)",
    background: "var(--card2)", color: "var(--ink)", fontSize: 14.5, outline: "none", fontFamily: "inherit",
  };
  const btn = (bg: string): React.CSSProperties => ({
    padding: "9px 16px", borderRadius: 10, border: "none", cursor: "pointer", fontWeight: 700,
    fontSize: 14.5, color: "#fff", background: bg, fontFamily: "inherit", whiteSpace: "nowrap", flexShrink: 0,
  });
  // 浅色底按钮：深色字 + 细边框，避免白字看不清
  const softBtn = (bg: string, fg: string, bd: string): React.CSSProperties => ({ ...btn(bg), color: fg, border: `1px solid ${bd}` });

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 97, display: "grid", placeItems: "center",
        background: "rgba(15,23,42,.45)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="theme-light"
        onClick={(e) => e.stopPropagation()}
        style={{ width: "min(560px, 94vw)", maxHeight: "88vh", display: "flex", flexDirection: "column",
          background: "#fff", border: "1px solid var(--line)", borderRadius: 22,
          boxShadow: "0 20px 50px rgba(15,23,42,.18)", overflow: "hidden" }}
      >
        {/* 头部 */}
        <div style={{ padding: "18px 20px", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", gap: 14 }}>
          <AvatarFace v={av} size={52} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 800, fontSize: 17 }}>{profile.name || "用户"}</div>
            <div style={{ fontSize: 15, color: "var(--mut)" }}>
              学号 {profile.studentNo || "—"} ·{" "}
              <span style={{ color: profile.role === "admin" || profile.role === "teacher" ? "#f5a623" : "var(--cyan)" }}>
                {profile.role === "admin" ? "管理员" : profile.role === "teacher" ? "教师" : "学生"}
              </span>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 14.5, color: "var(--mut)" }}>积分</div>
            <div style={{ fontWeight: 800, fontSize: 20, color: "var(--cyan)" }}>{profile.credits ?? "—"}</div>
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--mut)", cursor: "pointer", fontSize: 22, fontFamily: "inherit" }}>×</button>
        </div>

        {/* Tab */}
        <div style={{ display: "flex", gap: 4, padding: "10px 16px 0" }}>
          {([["account", "账号"], ["bill", "积分账单"]] as const).map(([k, label]) => (
            <button key={k} onClick={() => { setTab(k); setMsg(""); }}
              style={{ padding: "8px 14px", borderRadius: "10px 10px 0 0", border: "none", cursor: "pointer", fontFamily: "inherit",
                fontWeight: 700, fontSize: 14.5, color: tab === k ? "var(--ink)" : "var(--mut)",
                background: tab === k ? "var(--card2)" : "transparent" }}>
              {label}
            </button>
          ))}
        </div>

        <div style={{ padding: 18, overflowY: "auto" }}>
          {msg && <div style={{ marginBottom: 12, fontSize: 14, color: "#15803D", background: "rgba(94,224,160,.1)", border: "1px solid rgba(94,224,160,.3)", borderRadius: 10, padding: "9px 12px" }}>{msg}</div>}

          {/* 账号 */}
          {tab === "account" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 8 }}>头像</div>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <AvatarFace v={av} size={44} />
                  <button onClick={() => setPicking(!picking)} style={softBtn("#EEF3FF", "#2F5FD0", "#C7D4F5")}>
                    {picking ? "收起" : "🎨 更换头像（卡通 / 男生 / 女生 / 导师）"}
                  </button>
                </div>
                {picking && <div style={{ marginTop: 10 }}><AvatarPicker value={av} role={profile.role} onDone={() => setPicking(false)} /></div>}
              </div>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 8 }}>修改密码</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <input type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="新密码（≥6 位）" style={inputCss} />
                  <button onClick={changePwd} disabled={busy} style={btn("linear-gradient(120deg,var(--cyan),var(--violet))")}>保存</button>
                </div>
              </div>
              {["admin", "teacher"].includes(profile.role || "") && (
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, marginBottom: 8 }}>管理端</div>
                  <button onClick={() => { onClose(); router.push("/admin"); }} style={softBtn("#E6F6FA", "#0E7490", "#A5DCE8")}>
                    🛠 进入管理端 · 名册导入 / 学生 / 知识库 / 用量
                  </button>
                </div>
              )}
              <div style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}>
                <button onClick={logout} style={softBtn("#FDECEE", "#B91C1C", "#F5B5BD")}>
                  退出登录
                </button>
                <div style={{ marginTop: 12, textAlign: "center" }}>
                  <a href="/compliance" onClick={onClose} style={{ fontSize: 15, color: "var(--mut)", textDecoration: "none" }}>合规与隐私说明 ↗</a>
                </div>
              </div>
            </div>
          )}

          {/* 积分账单 */}
          {tab === "bill" && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12, fontSize: 14.5 }}>
                <span style={{ color: "var(--mut)" }}>近 50 条消耗记录</span>
                <span>累计消耗 <b style={{ color: "var(--cyan)" }}>{totalCost}</b> 分</span>
              </div>
              {usage.length === 0 ? (
                <div style={{ color: "var(--mut)", fontSize: 14.5, textAlign: "center", padding: "24px 0" }}>暂无消耗记录</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 1, border: "1px solid var(--line)", borderRadius: 12, overflow: "hidden" }}>
                  {usage.map((u, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 13px", background: "var(--card2)", fontSize: 14.5 }}>
                      <span style={{ fontWeight: 600 }}>{ACTION_LABEL[u.action] || u.action}</span>
                      <span style={{ flex: 1, color: "var(--mut)", fontSize: 14.5 }}>
                        {new Date(u.created_at).toLocaleString("zh-CN", { hour12: false })}
                      </span>
                      <span style={{ color: "#DC2626" }}>-{u.cost}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
