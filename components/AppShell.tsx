"use client";
// 全站外壳（深空星环 · 毛玻璃，2026-12-03）：左侧毛玻璃图标栏，鼠标移上去滑出展开（盖在内容上，不挤动页面），
// 当前页的高亮块在导航之间带回弹滑动（framer-motion layoutId）；可“固定展开”，选择记在本机浏览器。
// 导航再做减法：学生 5 项（今天 / 我的项目 / 课程 / 作品广场 / 成长档案），3D 园区与操作指南放到侧栏底部。
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, LayoutGroup } from "framer-motion";
import AccountButton from "./AccountButton";
import ProjectBar from "./ProjectBar";
type Role = "student" | "teacher" | "admin" | "guest";
type Item = { href: string; label: string; icon: keyof typeof ICONS; hard?: boolean };
const NAV: Record<Role, { items: Item[]; more: Item[] }> = {
  student: {
    items: [
      { href: "/today", label: "今天", icon: "sun" },
      { href: "/studio", label: "我的项目", icon: "folder" },
      { href: "/course", label: "课程", icon: "book" },
      { href: "/works", label: "作品广场", icon: "grid" },
      { href: "/me/archive", label: "成长档案", icon: "trend" },
    ],
    more: [
      { href: "/park", label: "3D 创业园区", icon: "home" },
      { href: "/guide", label: "操作指南", icon: "help" },
    ],
  },
  teacher: {
    items: [
      { href: "/teacher", label: "班级总览", icon: "home" },
      { href: "/teacher/ring", label: "星环开场", icon: "planet" },
      { href: "/teacher/live", label: "课堂大屏", icon: "screen" },
      { href: "/teacher/showcase", label: "作品展台", icon: "award" },
      { href: "/works", label: "作品广场", icon: "grid" },
      { href: "/admin?tab=growth", label: "成长与审核", icon: "chart", hard: true },
      { href: "/admin?tab=terms", label: "学期与名单", icon: "users", hard: true },
    ],
    more: [{ href: "/galaxy", label: "星系展示模式", icon: "planet" }],
  },
  admin: {
    items: [
      { href: "/admin?tab=terms", label: "学期与课程", icon: "calendar", hard: true },
      { href: "/admin?tab=roster", label: "名单导入", icon: "users", hard: true },
      { href: "/admin?tab=growth", label: "学生成长报告", icon: "chart", hard: true },
      { href: "/admin?tab=review", label: "作品与获奖审核", icon: "award", hard: true },
      { href: "/admin?tab=record", label: "教学记录与成果", icon: "book", hard: true },
      { href: "/admin?tab=llm", label: "模型配置", icon: "cpu", hard: true },
      { href: "/teacher", label: "班级总览", icon: "home" },
      { href: "/teacher/live", label: "课堂大屏", icon: "screen" },
    ],
    more: [{ href: "/galaxy", label: "星系展示模式", icon: "planet" }],
  },
  guest: {
    items: [
      { href: "/", label: "登录", icon: "home" },
      { href: "/course", label: "课程主线", icon: "book" },
    ],
    more: [],
  },
};

const ICONS = {
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z",
  book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7",
  layers: "M12 3 2 8l10 5 10-5zM2 13l10 5 10-5M2 17.5l10 5 10-5",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  award: "M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 14 7 22l5-3 5 3-1.5-8",
  planet: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM3 15c-1 2 0 3 3 2.5 3-.4 8-2.8 12-6 3-2.4 4-4.5 2.5-5",
  rocket: "M5 15c-1.5 1.5-2 4-2 6 2 0 4.5-.5 6-2M9 13l-2-2c1-4 5-8 13-8 0 8-4 12-8 13l-2-2M14 9a1 1 0 1 0 2 0 1 1 0 0 0-2 0",
  screen: "M3 4h18v12H3zM8 20h8M12 16v4",
  puzzle: "M9 3h6v3a2 2 0 1 0 4 0V3h2v6h-3a2 2 0 1 0 0 4h3v8h-6v-3a2 2 0 1 0-4 0v3H3v-8h3a2 2 0 1 0 0-4H3V3z",
  users: "M16 20v-2a4 4 0 0 0-8 0v2M12 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-3-3.4M17 4.3a3.5 3.5 0 0 1 0 6.4",
  calendar: "M4 5h16v16H4zM4 10h16M9 3v4M15 3v4",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  folder: "M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2zM8 11v4M12 11v2M16 11v5",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  trend: "M22 7l-8.5 8.5-5-5L2 17M16 7h6v6",
  help: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01",
  cpu: "M6 6h12v12H6zM9 9h6v6H9zM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4",
  pin: "M3 4h18v16H3zM9 4v16",
};

function Icon({ name }: { name: keyof typeof ICONS }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" style={{ flex: "none" }} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={ICONS[name]} /></svg>;
}

let roleCache: Role | null = null;
let leadCache = false;

export default function AppShell({ title, subtitle, children, actions }: { title: string; subtitle?: string; children: ReactNode; actions?: ReactNode }) {
  const path = usePathname() || "";
  const [role, setRole] = useState<Role | null>(roleCache);
  const [lead, setLead] = useState(leadCache);
  const [search, setSearch] = useState("");
  const [pin, setPin] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    setSearch(window.location.search);
    if (roleCache && roleCache !== "student") return; // 学生每次换页都刷新一下，刚当上组长就能看到身份
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then(({ user, profile, team }) => {
      leadCache = !!team?.lead; setLead(leadCache);
      const r: Role = !user ? "guest" : profile?.role === "admin" ? "admin" : profile?.role === "teacher" ? "teacher" : "student";
      roleCache = user ? r : null; setRole(r);
    }).catch(() => setRole("guest"));
  }, [path]);
  useEffect(() => { try { setPin(localStorage.getItem("ui-side-pin") === "1"); } catch { /* 忽略 */ } }, []);
  const togglePin = () => { const n = !pin; setPin(n); try { localStorage.setItem("ui-side-pin", n ? "1" : "0"); } catch { /* 忽略 */ } };
  const nav = NAV[role || "guest"];
  // 当前高亮：路径完全相同或为其子路径，取最长匹配；带 ?tab= 的链接还要求参数一致
  const matches = (href: string) => {
    const [p, q] = href.split("?");
    if (q) return path === p && search.includes(q);
    return path === p || (p !== "/" && path.startsWith(p + "/"));
  };
  const activeHref = [...nav.items, ...nav.more].map((i) => i.href).filter(matches).sort((a, b) => b.length - a.length)[0];
  const roleLabel = role === "admin" ? "管理员" : role === "teacher" ? "教师" : role === "student" ? (lead ? "团队负责人" : "学生") : "";
  const link = (it: Item, main: boolean) => {
    const on = it.href === activeHref;
    const inner = (
      <>
        {main && on && <motion.span layoutId="side-pill" className="side-pill" transition={{ type: "spring", stiffness: 420, damping: 30 }} />}
        {main && !on && hover === it.href && <motion.span layoutId="side-ghost" className="side-ghost" transition={{ type: "spring", stiffness: 520, damping: 36 }} />}
        <Icon name={it.icon} /><span className="side-label">{it.label}</span>
      </>
    );
    const p = { className: "side-link" + (on ? " on" : "") + (main ? "" : " minor"), title: it.label, onMouseEnter: () => setHover(it.href), "aria-current": on ? ("page" as const) : undefined };
    return it.hard ? <a key={it.href} href={it.href} {...p}>{inner}</a> : <Link key={it.href} href={it.href} {...p}>{inner}</Link>;
  };
  return (
    <div className={"app-shell" + (pin ? " pinned" : "")}>
      <aside className="app-side" onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); e.currentTarget.style.setProperty("--mx", e.clientX - r.left + "px"); e.currentTarget.style.setProperty("--my", e.clientY - r.top + "px"); }}>
        <span className="side-spot" aria-hidden />
        <Link href="/" className="app-brand">
          <span className="app-logo"><svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke="#fff" strokeWidth="2"><circle cx="16" cy="16" r="5" fill="#fff" /><ellipse cx="16" cy="16" rx="13" ry="6" transform="rotate(-25 16 16)" /></svg></span>
          <span className="side-label"><b>双创 AI 星际</b><small>{roleLabel ? roleLabel + (lead ? " · " : "端 · ") : ""}创新创业基础</small></span>
        </Link>
        <LayoutGroup id="side-nav">
          <nav className="app-nav" onMouseLeave={() => setHover(null)}>
            {nav.items.map((it) => link(it, true))}
          </nav>
        </LayoutGroup>
        <div className="side-foot">
          {nav.more.map((it) => link(it, false))}
          <button type="button" className="side-link minor" onClick={togglePin} title={pin ? "收起侧栏" : "固定展开侧栏"}>
            <Icon name="pin" /><span className="side-label">{pin ? "收起侧栏" : "固定展开侧栏"}</span>
          </button>
        </div>
      </aside>
      <div className="app-main">
        <div className="app-top">
          <div style={{ minWidth: 0 }}>
            <div className="app-title">{title}</div>
            {subtitle && <div className="app-sub">{subtitle}</div>}
          </div>
          <div style={{ marginLeft: "auto", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            {actions}
            <AccountButton />
          </div>
        </div>
        <div className="app-content">
          {role === "student" && path !== "/today" && <div style={{ marginBottom: 14 }}><ProjectBar dark /></div>}
          {children}
          <div className="app-foot">AI 生成内容仅供参考，最终判断由师生作出 · 数据最小化采集 · <Link href="/guide">学生操作指南</Link> · <Link href="/agents">智能体与数据治理说明</Link> · <Link href="/compliance">合规与隐私说明</Link></div>
        </div>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .app-shell{--rail:84px;--open:256px;min-height:100vh;color:var(--ink)}
        .app-side{position:fixed;left:16px;top:16px;bottom:16px;width:var(--rail);z-index:40;display:flex;flex-direction:column;padding:14px 12px;overflow:hidden;
          border-radius:24px;background:var(--glass);border:1px solid var(--line);box-shadow:var(--shadow);
          -webkit-backdrop-filter:blur(24px) saturate(170%);backdrop-filter:blur(24px) saturate(170%);
          transition:width .55s cubic-bezier(.2,.9,.2,1),background .4s}
        .app-side:hover,.app-side:focus-within,.pinned .app-side{width:var(--open);background:rgba(22,20,58,.72)}
        .side-spot{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(220px circle at var(--mx,50%) var(--my,50%),rgba(255,255,255,.16),transparent 60%)}
        .app-side:hover .side-spot{opacity:1}
        .app-brand{position:relative;display:flex;gap:12px;align-items:center;text-decoration:none;color:var(--ink);height:58px;padding-left:2px;margin-bottom:16px;white-space:nowrap}
        .app-brand b{display:block;font-size:17px;line-height:1.3}.app-brand small{display:block;font-size:12.5px;color:var(--mut)}
        .app-logo{width:52px;height:52px;border-radius:16px;background:var(--pill);display:grid;place-items:center;flex:none;box-shadow:0 6px 18px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.35)}
        .side-label{opacity:0;transform:translateX(-10px);transition:opacity .3s,transform .4s cubic-bezier(.2,.9,.2,1);white-space:nowrap;position:relative}
        .app-side:hover .side-label,.app-side:focus-within .side-label,.pinned .side-label{opacity:1;transform:none}
        .app-nav{position:relative;display:flex;flex-direction:column;gap:6px;flex:1;overflow-y:auto;overflow-x:hidden}
        .side-link{position:relative;display:flex;align-items:center;gap:16px;min-height:54px;padding:0 0 0 16px;border-radius:16px;color:var(--mut);text-decoration:none;font-size:16px;white-space:nowrap;transition:color .25s;font-family:inherit;background:none;border:0;cursor:pointer;text-align:left;width:100%}
        .side-link>svg,.side-link>.side-label{position:relative;z-index:1}
        .side-link:hover{color:var(--ink)}
        .side-link.on{color:#fff;font-weight:700}
        .side-link.minor{min-height:44px;font-size:14px;padding-left:17px}
        .side-pill,.side-ghost{position:absolute;inset:0;border-radius:16px;z-index:0}
        .side-pill{background:var(--pill);box-shadow:0 8px 24px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.35)}
        .side-ghost{background:var(--glass2);border:1px solid var(--line)}
        .side-foot{position:relative;display:flex;flex-direction:column;gap:2px;padding-top:10px;border-top:1px solid var(--line)}
        .app-main{min-width:0;display:flex;flex-direction:column;margin-left:calc(var(--rail) + 40px);transition:margin-left .55s cubic-bezier(.2,.9,.2,1)}
        .pinned .app-main{margin-left:calc(var(--open) + 40px)}
        .app-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:22px 28px 8px 0}
        .app-title{font-size:26px;font-weight:800;color:var(--ink);line-height:1.3;letter-spacing:.02em}
        .app-sub{font-size:15px;color:var(--mut);margin-top:2px}
        .app-content{padding:14px 28px 40px 0;max-width:1440px;width:100%}
        .app-foot{margin-top:40px;padding-top:14px;border-top:1px solid var(--line);font-size:13.5px;color:var(--mut)}
        .app-foot a{color:var(--mut)}
        @media (prefers-reduced-motion:reduce){.app-side,.side-label,.app-main{transition:none}}
        @media (max-width:900px){
          .app-side{position:sticky;top:0;left:0;bottom:auto;width:auto!important;border-radius:0;flex-direction:row;align-items:center;gap:6px;padding:8px 10px}
          .side-label{opacity:1;transform:none}.app-brand .side-label,.side-foot,.side-spot{display:none}
          .app-brand{height:auto;margin:0}.app-logo{width:40px;height:40px}
          .app-nav{flex-direction:row;overflow-x:auto}.side-link{width:auto;min-height:44px;padding:0 12px;gap:8px}
          .app-main,.pinned .app-main{margin-left:0}.app-top{padding:12px 16px}.app-content{padding:16px}
        }
      ` }} />
    </div>
  );
}
