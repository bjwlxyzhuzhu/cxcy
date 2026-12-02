"use client";
// 星环开场（教师投屏，放在授课工作台界面里，浅色）——表现形式参考作者本人的“商业银行 · AI 星环”课件：
//   开场简报（四张卡片 + 点亮星环）→ 星环：中心白光 = 本班 OPC 作品，周围彩色光团 = 智能体群体与人，
//   点一团光看它在做什么（信息卡：进入课件 / 返回星环）；正视 / 巡视（自动轮流介绍各群体）；左下角是实时统计。
// 所有亮度、粒子数、刻度条长度都来自数据库真实记录（见 components/ring/StarRing.tsx 的数据约定），不演示假数据。
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { api } from "@/components/arena/ui";
import AppShell from "@/components/AppShell";
import { SESSIONS, STAGES } from "@/lib/curriculum";
import type { RingCluster } from "@/components/ring/StarRing";

const StarRing = dynamic(() => import("@/components/ring/StarRing"), { ssr: false });

type Live = {
  classes: string[]; pick: string;
  seats: { seat: number; evidenceToday: number; aiToday: number; inArena: boolean; online: boolean }[];
  teams: { id: string; name: string; pdca?: { phase: string; round: number } | null }[];
  classroom: { no: number; title: string; open: boolean; core: string; peer: number; judge: number; reflect: number };
  arena: { turns: number; evidence: number } | null;
  lesson: { marks: { key: string }[]; unit_no: number } | null;
  summary: { size: number; online: number; aiToday: number; evidenceToday: number };
};

type Def = { key: string; code: string; name: string; avatar: string; color: string; desc: string; points: string[]; session: number; unit: string };
const DEFS: Def[] = [
  { key: "xc", code: "TUTOR", name: "小创 · 学习助手", avatar: "/human-fire.jpg", color: "#0E7490", desc: "陪学生把想法写清楚，不替学生写；它起草的内容都要学生核对认证。", points: ["假设与计划写清楚", "资料检索与讲解", "草稿待学生认证"], session: 1, unit: "今日 AI 使用" },
  { key: "users", code: "USERS", name: "数字用户群", avatar: "/avatars/customer.jpg", color: "#4338CA", desc: "由学生的真实访谈生成，每位数字用户都带原话出处，在 PDCA 的 D 环节与作品交锋。", points: ["按画像试用与质疑", "只说访谈里说过的话", "交锋记录可追溯"], session: 18, unit: "对局交锋" },
  { key: "invest", code: "INVEST", name: "投资人", avatar: "/avatars/investor.jpg", color: "#B45309", desc: "评委团成员：追问谁来付钱、付多少、有没有一位用户真的愿意付。", points: ["付费证据", "成本与替代方案", "只提问不打分"], session: 20, unit: "本节质询" },
  { key: "contest", code: "JUDGE", name: "比赛评委", avatar: "/avatars/judge.jpg", color: "#BE185D", desc: "评委团成员：追问证据是行为还是态度，和现有工具的区别在哪里。", points: ["证据类型", "不可替代性", "只提问不打分"], session: 20, unit: "本节质询" },
  { key: "industry", code: "MENTOR", name: "产业导师", avatar: "/avatars/expert.jpg", color: "#C2410C", desc: "评委团成员：从钛材车间、文博单位、景区现场追问方案能不能真用起来。", points: ["现场条件", "行业规范", "只提问不打分"], session: 20, unit: "本节质询" },
  { key: "user", code: "USER", name: "用户代表", avatar: "/avatars/supplier.jpg", color: "#15803D", desc: "评委团成员：第一次打开作品，30 秒内能做成什么、卡在哪一步。", points: ["上手体验", "流失原因", "只提问不打分"], session: 20, unit: "本节质询" },
  { key: "policy", code: "POLICY", name: "政策专家", avatar: "/avatars/legal.jpg", color: "#B91C1C", desc: "评委团成员：追问数据安全、隐私保护与 AI 生成内容的责任。", points: ["数据合规", "AI 伦理", "只提问不打分"], session: 15, unit: "本节质询" },
  { key: "peer", code: "PEER", name: "同伴", avatar: "/avatars/s1.jpg", color: "#4D7C0F", desc: "台下同学给演示作品挑问题并选依据类型，匿名汇总给被问的团队。", points: ["同伴提问", "互评有没有证据", "学生主导讨论"], session: 20, unit: "本节提问" },
  { key: "teacher", code: "TEACHER", name: "教师 · 人在环中", avatar: "/avatars/mentor.jpg", color: "#1D4ED8", desc: "确认作品部署、应用记录与获奖；随时点名某个团队、插入干预卡。", points: ["教学环节打点", "审核与确认", "干预卡"], session: 0, unit: "本节打点" },
];
const CARDS = [
  { title: "认识 OPC", icon: "🤖", bg: "linear-gradient(160deg,#E0F2FE,#BAE6FD)" },
  { title: "数字用户群", icon: "👥", bg: "linear-gradient(160deg,#EDE9FE,#C4B5FD)" },
  { title: "评委团质询", icon: "⚖️", bg: "linear-gradient(160deg,#FEF9C3,#FDE68A)" },
  { title: "人判断 · AI 执行", icon: "🧭", bg: "linear-gradient(160deg,#DCFCE7,#BBF7D0)" },
];

export default function RingPage() {
  const [d, setD] = useState<Live | null>(null);
  const [klass, setKlass] = useState("");
  const [no, setNo] = useState(0);
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [tour, setTour] = useState(false);
  const [intro, setIntro] = useState(true);
  const stage = useRef<HTMLDivElement>(null);
  const load = useCallback(async () => {
    try {
      const r = await api<Live>(`/api/teacher/live?${no ? `session=${no}&` : ""}${klass ? `class=${encodeURIComponent(klass)}` : ""}`);
      setD(r); setErr("");
      if (!klass && r.pick) setKlass(r.pick);
      if (!no) setNo(r.lesson?.unit_no || r.classroom.no);
    } catch (e) { setErr((e as Error).message); }
  }, [klass, no]);
  useEffect(() => { load(); const t = setInterval(load, 10000); return () => clearInterval(t); }, [load]);

  const count = (k: string) => {
    if (!d) return 0;
    if (k === "xc") return d.summary.aiToday;
    if (k === "users") return d.arena?.turns || 0;
    if (k === "peer") return d.classroom.peer;
    if (k === "teacher") return d.lesson?.marks.length || 0;
    return d.classroom.judge; // 评委团 5 角色：每次质询 5 位都会发言
  };
  const clusters: RingCluster[] = useMemo(() => DEFS.map((x) => ({ key: x.key, code: x.code, name: x.name, color: x.color, avatar: x.avatar, n: count(x.key) })), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const bars = useMemo(() => (d?.seats || []).map((s) => s.evidenceToday + s.aiToday + (s.inArena ? 1 : 0)), [d]);

  // 巡视：每 6 秒介绍下一个群体（只在有记录的群体间轮换；都没有时依次介绍全部）
  useEffect(() => {
    if (!tour) return;
    const live = DEFS.filter((x) => count(x.key) > 0);
    const list = live.length ? live : DEFS;
    let i = 0; setSel(list[0].key);
    const t = setInterval(() => { i = (i + 1) % list.length; setSel(list[i].key); }, 6000);
    return () => clearInterval(t);
  }, [tour, d]); // eslint-disable-line react-hooks/exhaustive-deps

  const def = DEFS.find((x) => x.key === sel);
  const sessionOfDef = def ? SESSIONS.find((s) => s.no === (def.session || no)) : null;
  const cr = d?.classroom;

  const actions = (
    <span style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <select value={klass} onChange={(e) => setKlass(e.target.value)} style={selS}>{(d?.classes || []).map((k) => <option key={k} value={k}>{k}</option>)}</select>
      <select value={no} onChange={(e) => setNo(Number(e.target.value))} style={selS}>{SESSIONS.map((x) => <option key={x.no} value={x.no}>第 {x.no} 次 · {x.title}</option>)}</select>
      <button onClick={() => { setTour(false); setSel(null); }} style={btn(!tour)}>正视</button>
      <button onClick={() => setTour(true)} style={btn(tour)}>巡视</button>
      <button onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else stage.current?.requestFullscreen?.(); }} style={btn(false)}>全屏</button>
      <Link href="/teacher/live" style={btn(false)}>课堂大屏 →</Link>
    </span>
  );

  return (
    <AppShell title="星环开场" subtitle={cr ? `第 ${cr.no} 次 · ${cr.title}${cr.open ? " · 公开课" : ""}` : "本班作品与智能体、师生协同全景"} actions={actions}>
    <div ref={stage} style={{ position: "relative", height: "max(600px, calc(100vh - 290px))", background: "#02040B", border: "1px solid #1E293B", borderRadius: 8, overflow: "hidden", color: "#0F172A" }}>
      <StarRing clusters={clusters} core={{ label: `本班 OPC 作品 · ${d?.teams.length ?? 0} 个`, n: d?.teams.length || 0 }} bars={bars} arcColors={STAGES.map((s) => s.color)} selected={sel} onPick={(k) => { setSel(k); setTour(false); }} />
      {/* 实时统计（教室工作台的数据条，浮在舞台左下角） */}
      <div style={{ position: "absolute", left: 12, bottom: 12, zIndex: 5, display: "flex", gap: 8, flexWrap: "wrap", maxWidth: "calc(100% - 24px)" }}>
        {[["今日学习证据", d?.summary.evidenceToday ?? "—"], ["在线学生", d ? `${d.summary.online}/${d.summary.size}` : "—"], ["本节质询", cr?.judge ?? "—"], ["本节反思", cr?.reflect ?? "—"]].map(([l, v]) => (
          <div key={l as string} style={{ background: "rgba(255,255,255,.96)", border: "1px solid #CBD5E1", borderRadius: 8, padding: "6px 14px", whiteSpace: "nowrap" }}>
            <span style={{ fontSize: 14, color: "#334155" }}>{l} </span><b style={{ fontSize: 22, color: "#1E3A8A" }}>{v}</b>
          </div>
        ))}
      </div>

      {err && <div style={{ position: "absolute", top: 54, left: 14, color: "#B91C1C", zIndex: 5 }}>{err}</div>}

      {/* 信息卡 */}
      {def && (
        <div style={{ position: "absolute", right: 12, top: 12, maxHeight: "calc(100% - 24px)", overflowY: "auto", width: "min(820px, 52%)", background: "rgba(255,255,255,.96)", border: `1px solid ${def.color}66`, borderRadius: 4, padding: "16px 18px", zIndex: 6, boxShadow: "0 18px 40px rgba(15,23,42,.2)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={def.avatar} alt="" style={{ width: 120, height: 120, borderRadius: "50%", objectFit: "cover", objectPosition: "50% 15%", border: `3px solid ${def.color}`, flex: "none" }} />
            <span style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontWeight: 900, color: def.color }}>{def.code}</span>
            <b style={{ fontSize: 20, color: "#0F172A" }}>{def.name}{def.key === "teacher" || def.key === "peer" ? "" : " · 智能体"}</b>
            <span style={{ marginLeft: "auto", fontSize: 13, border: `1px solid ${count(def.key) ? "#22D3EE" : "#CBD5E1"}`, color: count(def.key) ? "#0E7490" : "#334155", padding: "2px 8px", borderRadius: 3 }}>{count(def.key) ? "在线" : "待命"}</span>
          </div>
          <div style={{ fontSize: 13.5, color: "#B45309", margin: "6px 0 8px" }}>对应课程：第 {sessionOfDef?.no} 次 · {sessionOfDef?.title} · {def.unit} {count(def.key)} 次</div>
          <div style={{ fontSize: 15.5, lineHeight: 1.7, color: "#0F172A" }}>{def.desc}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2,1fr)", gap: 4, margin: "10px 0 12px" }}>
            {def.points.map((p) => <span key={p} style={{ fontSize: 14.5, color: "#1F2937" }}><span style={{ color: def.color, marginRight: 6 }}>■</span>{p}</span>)}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {sessionOfDef && <Link href={`/course/${sessionOfDef.no}`} style={{ background: "#0E7490", color: "#fff", fontWeight: 800, padding: "10px 18px", borderRadius: 3, textDecoration: "none" }}>进入课件 ▶</Link>}
            <button onClick={() => { setSel(null); setTour(false); }} style={{ background: "transparent", color: "#0F172A", border: "1px solid #CBD5E1", padding: "10px 18px", borderRadius: 3, cursor: "pointer", fontFamily: "inherit" }}>返回星环</button>
          </div>
        </div>
      )}
      {sel === "core" && (
        <div style={{ position: "absolute", right: 12, top: 12, maxHeight: "calc(100% - 24px)", overflowY: "auto", width: "min(820px, 52%)", background: "rgba(255,255,255,.96)", border: "1px solid #F8FAFC55", borderRadius: 4, padding: "16px 18px", zIndex: 6 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}><span style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontWeight: 900 }}>CORE</span><b style={{ fontSize: 20, color: "#0F172A" }}>本班 OPC 作品</b></div>
          <div style={{ fontSize: 13.5, color: "#B45309", margin: "6px 0 8px" }}>{cr?.core}</div>
          <div style={{ display: "grid", gap: 4, maxHeight: 180, overflowY: "auto" }}>
            {(d?.teams || []).map((t) => <span key={t.id} style={{ fontSize: 15 }}><span style={{ color: "#0F172A", marginRight: 6 }}>■</span>{t.name}{t.pdca ? ` · 第 ${t.pdca.round} 轮 ${t.pdca.phase === "done" ? "已完成" : t.pdca.phase.toUpperCase()}` : ""}</span>)}
            {!d?.teams.length && <span style={{ fontSize: 15, color: "#334155" }}>这个班级还没有项目团队。</span>}
          </div>
          <button onClick={() => setSel(null)} style={{ marginTop: 12, background: "transparent", color: "#0F172A", border: "1px solid #CBD5E1", padding: "10px 18px", borderRadius: 3, cursor: "pointer", fontFamily: "inherit" }}>返回星环</button>
        </div>
      )}

      {!sel && !intro && <div style={{ position: "absolute", left: "50%", top: 16, transform: "translateX(-50%)", zIndex: 6, background: "#FACC15", color: "#1F2937", fontWeight: 800, fontSize: 16, padding: "10px 22px", borderRadius: 999, boxShadow: "0 0 24px rgba(250,204,21,.5)", whiteSpace: "nowrap" }}>点击任意一团光，看这个智能体在做什么</div>}

      {/* 开场简报 */}
      {intro && (
        <div style={{ position: "absolute", inset: 0, zIndex: 10, background: "rgba(255,255,255,.92)", backdropFilter: "blur(5px)", display: "grid", placeItems: "center", padding: 16, overflowY: "auto" }}>
          <div style={{ textAlign: "center", maxWidth: 1000 }}>
            <div style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontSize: 13, letterSpacing: 4, color: "#0E7490" }}>OPC STARTUP · AI WORK PARTNER</div>
            <div style={{ fontSize: "clamp(34px,5.6vw,56px)", fontWeight: 900, lineHeight: 1.25, margin: "10px 0 6px", color: "#0F172A", fontFamily: "'Songti SC','STSong','SimSun',serif" }}>让AI智能体<br />成为创业搭子</div>
            <div style={{ fontSize: 20, color: "#1F2937" }}>{cr ? `第 ${cr.no} 次课 · ${cr.title}` : "创新创业基础"} · 数字用户群 · 评委团质询 · 人判断、AI 执行</div>
            <div style={{ display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap", margin: "26px 0" }}>
              {CARDS.map((c, i) => (
                <div key={c.title} style={{ width: 200, borderRadius: 14, background: "#fff", padding: 8, transform: `rotate(${[-6, 3, -2, 6][i]}deg)`, boxShadow: "0 14px 30px rgba(0,0,0,.45)" }}>
                  <div style={{ height: 120, borderRadius: 10, background: c.bg, display: "grid", placeItems: "center", fontSize: 54 }}>{c.icon}</div>
                  <div style={{ color: "#0F172A", fontWeight: 900, fontSize: 15.5, marginTop: 6 }}>{c.title}</div>
                </div>
              ))}
            </div>
            <button onClick={() => setIntro(false)} style={{ background: "#0E7490", color: "#fff", border: "none", fontWeight: 900, fontSize: 20, padding: "16px 40px", borderRadius: 4, cursor: "pointer", fontFamily: "inherit", boxShadow: "0 10px 30px rgba(34,211,238,.45)" }}>点亮星环 ▶</button>
          </div>
        </div>
      )}
    </div>
    </AppShell>
  );
}

const selS: React.CSSProperties = { padding: "6px 8px", borderRadius: 3, border: "1px solid #94A3B8", background: "#fff", color: "#0F172A", fontFamily: "inherit", fontSize: 14, maxWidth: 260 };
const btn = (on: boolean): React.CSSProperties => ({ fontSize: 14, fontWeight: 700, padding: "6px 12px", borderRadius: 3, cursor: "pointer", fontFamily: "inherit", textDecoration: "none", border: `1px solid ${on ? "#22D3EE" : "#CBD5E1"}`, background: on ? "#0E7490" : "rgba(255,255,255,.96)", color: on ? "#fff" : "#0F172A" });
