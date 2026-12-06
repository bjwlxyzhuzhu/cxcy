"use client";
// 登录页（深空星环）：左侧是智能体在星环上自动工作的动效，右侧毛玻璃登录卡，学生 / 教师 / 管理员三个标签。
// 角色标签只改变提示文字；登录后按账号的真实角色进入各自首页。
import { useState } from "react";
import Link from "next/link";
import LoginOrbit from "./LoginOrbit";
const ROLES = [
  { key: "student", label: "学生", account: "学号", hint: "用学号和老师发给你的初始密码登录，首次登录后请修改密码" },
  { key: "teacher", label: "教师", account: "工号", hint: "教师账号由管理员导入，登录后进入班级总览" },
  { key: "admin", label: "管理员", account: "工号", hint: "管理员负责设置学期课程、导入名单" },
] as const;


export default function LoginPortal() {
  const [role, setRole] = useState<(typeof ROLES)[number]>(ROLES[0]);
  const [acc, setAcc] = useState("");
  const [pwd, setPwd] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!acc.trim() || !pwd) { setErr(`请输入${role.account}和密码`); return; }
    setErr(""); setBusy(true);
    try {
      const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ account: acc.trim(), password: pwd }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error || `${role.account}或密码不正确`); setBusy(false); return; }
      const me = await fetch("/api/auth/me", { cache: "no-store" }).then((x) => x.json()).catch(() => ({}));
      const real = me?.profile?.role;
      window.location.href = real === "admin" ? "/admin?tab=terms" : real === "teacher" ? "/teacher" : "/today";
    } catch { setErr("网络连接出错，请稍后再试"); setBusy(false); }
  }
  return (
    <div className="lp">
      {/* 左侧：星环上智能体自动工作的动效，只留品牌名和一句话 */}
      <div className="lp-brand on-dark">
        <LoginOrbit />
        <div className="lp-title">
          <div className="lp-logo">创</div>
          <div><h1 className="lp-h1">双创 AI 星际</h1><div className="lp-sub">AI 执行，人判断</div></div>
        </div>
      </div>

      <div className="lp-side">
        <form className="lp-card" onSubmit={submit}>
          <div className="lp-tabs" role="tablist">
            {ROLES.map((r) => (
              <button key={r.key} type="button" role="tab" aria-selected={role.key === r.key} className={role.key === r.key ? "on" : ""} onClick={() => { setRole(r); setErr(""); }}>{r.label}</button>
            ))}
          </div>
          <label className="lp-lab" htmlFor="acc">{role.account}</label>
          <input id="acc" className="lp-in" value={acc} onChange={(e) => setAcc(e.target.value)} placeholder={`请输入${role.account}`} autoComplete="username" />
          <label className="lp-lab" htmlFor="pwd">密码</label>
          <input id="pwd" className="lp-in" type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} placeholder="请输入密码" autoComplete="current-password" />
          {err && <div className="lp-err">{err}</div>}
          <button className="lp-btn" disabled={busy}>{busy ? "登录中…" : "登录"}</button>
          <div className="lp-hint">{role.hint}</div>
        </form>
        <div className="lp-links">
          <Link href="/galaxy">星系展示模式</Link><span>·</span><Link href="/compliance">合规与隐私说明</Link>
        </div>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .lp{min-height:100vh;display:flex;color:var(--ink)}
        .lp-brand{flex:1.5;position:relative;overflow:hidden;min-height:100vh}
        .lp-title{position:absolute;left:40px;top:36px;display:flex;align-items:center;gap:14px;pointer-events:none}
        .lp-logo{width:52px;height:52px;border-radius:16px;background:var(--pill);color:#fff;display:grid;place-items:center;font-size:24px;font-weight:900;box-shadow:0 10px 30px rgba(124,107,255,.45),inset 0 1px 0 rgba(255,255,255,.4)}
        .lp-h1{font-size:30px;font-weight:800;margin:0;line-height:1.2;letter-spacing:2px;background:linear-gradient(90deg,#EEF1FF,#A99BFF 60%,#7FE3FF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .lp-sub{font-size:15px;color:var(--mut);letter-spacing:.2em}
        .lp-side{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:40px 24px}
        .lp-card{width:100%;max-width:420px;background:var(--glass2);border:1px solid var(--line);border-radius:24px;box-shadow:0 24px 60px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.14);padding:30px;backdrop-filter:blur(22px) saturate(150%)}
        .lp-tabs{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--card2);border:1px solid var(--line);margin-bottom:22px}
        .lp-tabs button{flex:1;background:none;border:none;font-family:inherit;font-size:16px;padding:9px 0;cursor:pointer;color:var(--mut);border-radius:10px;font-weight:700}
        .lp-tabs button.on{color:#fff;background:var(--pill)}
        .lp-lab{display:block;font-size:15px;color:var(--mut);margin:12px 0 6px}
        .lp-in{width:100%;padding:13px 14px;font-size:16px;border:1px solid var(--line);border-radius:12px;font-family:inherit;outline:none;color:var(--ink);background:var(--card2)}
        .lp-in::placeholder{color:rgba(180,186,223,.6)}
        .lp-in:focus{border-color:#38D6FF;box-shadow:0 0 0 3px rgba(56,214,255,.2)}
        .lp-err{color:#FF9B9B;font-size:15px;margin-top:10px}
        .lp-btn{width:100%;margin-top:22px;padding:14px;font-size:17px;font-weight:800;color:#fff;background:var(--pill);border:none;border-radius:14px;cursor:pointer;font-family:inherit;box-shadow:0 10px 28px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.35)}
        .lp-btn:disabled{opacity:.6}
        .lp-hint{font-size:14px;color:var(--mut);margin-top:14px;line-height:1.6}
        .lp-links{display:flex;gap:8px;margin-top:18px;font-size:14.5px;color:var(--mut)}
        .lp-links a{color:#7FE3FF;text-decoration:none}
        @media (max-width:900px){.lp{flex-direction:column}.lp-brand{min-height:52vh}.lp-title{left:20px;top:20px}}
      ` }} />
    </div>
  );
}
