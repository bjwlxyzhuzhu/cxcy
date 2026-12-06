"use client";
// 创业OPC园区（学生首页，全屏沉浸）——表现形式参考作者本人的“智慧监所训练园区”课件：
//   开场任务简报（四张卡片 + 进入园区）→ 3D 园区（俯视 / 巡视 / 夜间）→ 点楼：屋顶掀开 + 深色信息卡（进入课件 / 返回园区）
//   底部深色时间轴 = 生命线 9 个阶段（每格注明第几次课）。楼与时间轴的状态全部来自成长档案的真实记录。
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/components/arena/ui";
import { STAGES, SESSIONS, stageOf, AWARD_LEVEL_LABEL, ROOF } from "@/lib/curriculum";
import type { ParkStage } from "@/components/campus/OpcPark3D";
import { world, useWorld } from "@/lib/worldStore";
// 3D 场景本身由根布局里的共享世界（components/world/WorldLayer.tsx）绘制；本页只画 HUD（顶栏、信息卡、时间轴、开场简报）

type StageState = { key: string; status: "done" | "doing" | "todo"; at: string | null };
type Archive = { project: { id: string; name: string } | null; stages: StageState[]; awards: { id: string; kind: string; contest: string; level: string; rank: string; status: string }[] };
type Answer = { session_no: number; item_key: string };

const CARDS = [
  { title: "认识 OPC", icon: "🤖", sub: "一人公司 + 智能体员工", bg: "linear-gradient(160deg,#E0F2FE,#BAE6FD)" },
  { title: "研 · 演 · 评 · 改", icon: "🔁", sub: "PDCA 闯关", bg: "linear-gradient(160deg,#FCE7F3,#FBCFE8)" },
  { title: "数字用户群", icon: "👥", sub: "虚实融合验证", bg: "linear-gradient(160deg,#FEF9C3,#FDE68A)" },
  { title: "评委团质询", icon: "⚖️", sub: "用证据回应", bg: "linear-gradient(160deg,#DCFCE7,#BBF7D0)" },
];

export default function ParkPage() {
  const [ar, setAr] = useState<Archive | null>(null);
  const [done, setDone] = useState<Set<number>>(new Set());
  const [err, setErr] = useState("");
  const ws = useWorld();
  const sel = ws.selected, mode = ws.mode;
  const setSel = (k: string | null) => world.set({ selected: k });
  const setMode = (m: typeof mode) => world.set({ mode: m });
  const [flatPick, setFlat] = useState(false);
  const flat = flatPick || ws.failed;
  const [intro, setIntro] = useState(true);
  const [hint, setHint] = useState(true);

  useEffect(() => { try { if (sessionStorage.getItem("park-intro") === "1") setIntro(false); } catch { /* 忽略 */ } }, []);
  const enter = () => { setIntro(false); try { sessionStorage.setItem("park-intro", "1"); } catch { /* 忽略 */ } };
  const load = useCallback(async () => {
    try {
      const [a, ans] = await Promise.all([api<Archive>("/api/me/archive"), api<{ items: Answer[] }>("/api/me/answer")]);
      setAr(a); setDone(new Set(ans.items.filter((x) => x.item_key === "reflect").map((x) => x.session_no)));
    } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const pick = (k: string | null) => { setSel(k); if (k) setHint(false); };

  if (err) return <div style={{ ...dark, display: "grid", placeItems: "center" }}><div>{/未登录/.test(err) ? <>请先<Link href="/" style={{ color: "#15803D" }}>登录</Link>。</> : err}</div></div>;

  const stages: ParkStage[] = STAGES.map((s) => {
    const list = SESSIONS.filter((x) => x.stage === s.key);
    return { key: s.key, no: s.no, label: s.label, icon: s.icon, color: s.color, status: ar?.stages.find((x) => x.key === s.key)?.status || "todo", sessions: `第 ${list[0].no}${list.length > 1 ? `–${list[list.length - 1].no}` : ""} 次课` };
  });
  const honors = (ar?.awards || []).filter((a) => a.status === "confirmed");
  const curIdx = stages.findIndex((s) => s.status !== "done");
  const picked = sel && sel !== "honor" ? stageOf(sel) : null;
  const pIdx = picked ? picked.no - 1 : -1;
  const pList = picked ? SESSIONS.filter((s) => s.stage === picked.key) : [];
  const nextIn = pList.find((s) => !done.has(s.no)) || pList[0];
  const stState = picked ? stages[pIdx].status : "todo";

  return (
    <div style={{ position: "fixed", inset: 0, overflow: "hidden", fontFamily: "inherit", pointerEvents: "none", background: flat ? "#8EDB6A" : "transparent" }} className="park-hud">
      <style dangerouslySetInnerHTML={{ __html: `.park-hud > *{pointer-events:auto}` }} />
      {ar && flat && <Flat stages={stages} onPick={pick} />}

      {/* 顶栏 */}
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", background: "linear-gradient(180deg,rgba(255,255,255,.96),rgba(2,6,23,0))", color: "var(--ink)", zIndex: 5, flexWrap: "wrap" }}>
        <span style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontWeight: 800, letterSpacing: 2, fontSize: 14 }}>AI PARK</span>
        <b style={{ color: "#15803D", fontSize: 17 }}>创业OPC园区</b>
        {ar?.project && <span style={{ fontSize: 14, color: "#1F2937" }}>我的 OPC：{ar.project.name}</span>}
        <span style={{ marginLeft: "auto", display: "flex", gap: 6, flexWrap: "wrap" }}>
          {([["top", "俯视"], ["tour", "巡视"], ["night", "夜间"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => { setMode(k); if (k !== "tour") pick(null); }} style={topBtn(mode === k)}>{l}</button>
          ))}
          <button onClick={() => setFlat(!flat)} style={topBtn(false)}>{flat ? "3D" : "平面"}</button>
          <Link href="/course" style={topBtn(false)}>我的课程</Link>
          <Link href="/me/archive" style={topBtn(false)}>成长档案</Link>
          <Link href="/studio" style={topBtn(false)}>我的团队</Link>
          <Link href="/works" style={topBtn(false)}>作品广场</Link>
          <Link href="/guide" style={topBtn(false)}>操作指南</Link>
        </span>
      </div>

      {/* 信息卡：点楼后出现 */}
      {picked && (
        <div style={{ position: "absolute", left: "50%", bottom: 96, transform: "translateX(-50%)", width: "min(460px, calc(100vw - 24px))", background: "rgba(255,255,255,.96)", border: "1px solid rgba(74,222,128,.45)", borderRadius: 4, color: "var(--ink)", padding: "16px 18px", zIndex: 6, boxShadow: "0 18px 40px rgba(0,0,0,.4)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontWeight: 900, fontSize: 18, color: `color-mix(in srgb, ${ROOF[pIdx]} 45%, #0B1220)` }}>{String(picked.no).padStart(2, "0")}</span>
            <b style={{ fontSize: 20, color: "var(--ink)" }}>{picked.label}</b>
            <span style={{ marginLeft: "auto", fontSize: 13, border: `1px solid ${stState === "done" ? "#4ADE80" : stState === "doing" ? "#FACC15" : "#64748B"}`, color: stState === "done" ? "#15803D" : stState === "doing" ? "#B45309" : "#CBD5E1", padding: "2px 8px", borderRadius: 3 }}>{stState === "done" ? "已完成" : stState === "doing" ? "进行中" : "未开始"}</span>
          </div>
          <div style={{ fontSize: 13.5, color: "#B45309", margin: "6px 0 8px" }}>生命线第 {picked.no} 站 · {stages[pIdx].sessions} · 理论 {pList.filter((s) => s.type === "theory").length} 次 / 上机 {pList.filter((s) => s.type === "lab").length} 次</div>
          <div style={{ fontSize: 15.5, lineHeight: 1.7, color: "var(--ink)" }}>{picked.goal}。完成标志：{picked.doneWhen}。</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 4, margin: "10px 0 12px" }}>
            {pList.map((s) => (
              <Link key={s.no} href={`/course/${s.no}`} style={{ fontSize: 14.5, color: done.has(s.no) ? "#15803D" : "#1F2937", textDecoration: "none" }}>
                <span style={{ color: "#15803D", marginRight: 6 }}>■</span>第 {s.no} 次 · {s.type === "lab" ? "上机" : "理论"} · {s.title}{s.open ? " ★公开课" : ""}{done.has(s.no) ? " ✓" : ""}
              </Link>
            ))}
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            {nextIn && <Link href={`/course/${nextIn.no}`} style={{ background: "#4ADE80", color: "#052E16", fontWeight: 800, padding: "10px 18px", borderRadius: 3, textDecoration: "none", fontSize: 15.5 }}>进入课件 ▶</Link>}
            <button onClick={() => { pick(null); if (mode === "tour") setMode("top"); }} style={{ background: "transparent", color: "var(--ink)", border: "1px solid #CBD5E1", padding: "10px 18px", borderRadius: 3, fontSize: 15.5, cursor: "pointer", fontFamily: "inherit" }}>返回园区</button>
          </div>
        </div>
      )}
      {sel === "honor" && (
        <div style={{ position: "absolute", left: "50%", bottom: 96, transform: "translateX(-50%)", width: "min(440px, calc(100vw - 24px))", background: "rgba(255,255,255,.96)", border: "1px solid rgba(250,204,21,.5)", borderRadius: 4, color: "var(--ink)", padding: "16px 18px", zIndex: 6 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}><span style={{ color: "#B45309", fontWeight: 900 }}>★</span><b style={{ fontSize: 20, color: "var(--ink)" }}>荣誉馆</b></div>
          <div style={{ fontSize: 13.5, color: "#B45309", margin: "6px 0 8px" }}>参赛与获奖经老师审核后入馆 · 只进档案，不计课程成绩</div>
          {!honors.length && <div style={{ fontSize: 15 }}>还没有入馆的荣誉。</div>}
          {honors.map((a) => <div key={a.id} style={{ fontSize: 15, margin: "4px 0" }}><span style={{ color: "#15803D", marginRight: 6 }}>■</span>{a.contest} · {AWARD_LEVEL_LABEL[a.level]} {a.rank}</div>)}
          <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
            <Link href="/me/archive" style={{ background: "#FACC15", color: "#422006", fontWeight: 800, padding: "10px 18px", borderRadius: 3, textDecoration: "none" }}>登记参赛获奖 ▶</Link>
            <button onClick={() => pick(null)} style={{ background: "transparent", color: "var(--ink)", border: "1px solid #CBD5E1", padding: "10px 18px", borderRadius: 3, cursor: "pointer", fontFamily: "inherit" }}>返回园区</button>
          </div>
        </div>
      )}

      {/* 底部时间轴：9 个阶段 */}
      <div style={{ position: "absolute", left: 10, right: 10, bottom: 10, zIndex: 5, display: "flex", gap: 4, padding: 6, background: "rgba(255,255,255,.96)", border: "1px solid rgba(74,222,128,.25)", borderRadius: 4, overflowX: "auto" }}>
        {stages.map((s, i) => {
          const on = sel === s.key, cur = i === curIdx;
          return (
            <button key={s.key} onClick={() => pick(s.key)} style={{ flex: "1 0 96px", cursor: "pointer", fontFamily: "inherit", textAlign: "center", padding: "6px 4px", borderRadius: 3, border: `1px solid ${on ? "#FACC15" : cur ? "#4ADE80" : "rgba(148,163,184,.25)"}`, background: on ? "rgba(250,204,21,.12)" : "var(--card2)", color: "var(--ink)" }}>
              <div style={{ fontSize: 14.5, fontWeight: 700 }}><span style={{ color: `color-mix(in srgb, ${ROOF[i]} 45%, #0B1220)`, fontFamily: "ui-monospace,Menlo,Consolas,monospace" }}>{String(s.no).padStart(2, "0")}</span> {s.label}{s.status === "done" ? <span style={{ color: "#15803D" }}> ✓</span> : ""}</div>
              <div style={{ fontSize: 12, color: "var(--mut)", fontFamily: "ui-monospace,Menlo,Consolas,monospace" }}>{s.sessions}</div>
            </button>
          );
        })}
      </div>
      {hint && !intro && !sel && <div style={{ position: "absolute", left: "50%", bottom: 92, transform: "translateX(-50%)", zIndex: 6, background: "#FACC15", color: "#1F2937", fontWeight: 800, fontSize: 16, padding: "10px 22px", borderRadius: 999, boxShadow: "0 8px 24px rgba(250,204,21,.45)", whiteSpace: "nowrap" }}>点击任意一栋楼，屋顶会掀开</div>}

      {/* 开场任务简报 */}
      {intro && (
        <div style={{ position: "absolute", inset: 0, zIndex: 10, background: "rgba(255,255,255,.96)", backdropFilter: "blur(6px)", display: "grid", placeItems: "center", padding: 16, overflowY: "auto" }}>
          <div style={{ textAlign: "center", color: "var(--ink)", maxWidth: 1000 }}>
            <div style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontSize: 13, letterSpacing: 4, color: "#15803D" }}>MISSION BRIEFING · 创业 AI 训练营</div>
            <div style={{ fontSize: "clamp(36px,6vw,58px)", fontWeight: 900, margin: "8px 0 4px", fontFamily: "'Songti SC','STSong','SimSun',serif" }}>与AI共创</div>
            <div style={{ fontSize: 20, color: "var(--ink)" }}>创新创业基础 · 44 课时走完一件智能体作品：从定方向到参赛获奖</div>
            <div style={{ display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap", margin: "26px 0" }}>
              {CARDS.map((c, i) => (
                <div key={c.title} style={{ width: 210, borderRadius: 14, background: "#fff", padding: 8, transform: `rotate(${[-6, 3, -2, 6][i]}deg)`, boxShadow: "0 14px 30px rgba(0,0,0,.35)" }}>
                  <div style={{ height: 120, borderRadius: 10, background: c.bg, display: "grid", placeItems: "center", fontSize: 54 }}>{c.icon}</div>
                  <div style={{ color: "var(--ink)", fontWeight: 900, fontSize: 16, marginTop: 6 }}>{c.title}</div>
                  <div style={{ color: "var(--mut)", fontSize: 12.5 }}>{c.sub}</div>
                </div>
              ))}
            </div>
            <button onClick={enter} style={{ background: "linear-gradient(90deg,#22C55E,#4ADE80)", color: "#052E16", border: "none", fontWeight: 900, fontSize: 20, padding: "16px 40px", borderRadius: 4, cursor: "pointer", fontFamily: "inherit", boxShadow: "0 10px 30px rgba(74,222,128,.45)" }}>进入园区 ▶</button>
            {ar && <div style={{ marginTop: 14, fontSize: 14.5, color: "#1F2937" }}>已完成 {stages.filter((s) => s.status === "done").length} / 9 个阶段 · 已上完 {done.size} / 22 次课</div>}
          </div>
        </div>
      )}
    </div>
  );
}

const dark: React.CSSProperties = { position: "fixed", inset: 0, background: "#F4F6FA", color: "var(--ink)", fontSize: 16 };
const topBtn = (on: boolean): React.CSSProperties => ({ fontSize: 14, fontWeight: 700, padding: "6px 12px", borderRadius: 3, cursor: "pointer", fontFamily: "inherit", textDecoration: "none", border: `1px solid ${on ? "#4ADE80" : "rgba(148,163,184,.4)"}`, background: on ? "#4ADE80" : "rgba(255,255,255,.96)", color: on ? "#052E16" : "#0F172A" });

function Flat({ stages, onPick }: { stages: ParkStage[]; onPick: (k: string) => void }) {
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "auto", padding: "70px 16px 100px", display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: 12, alignContent: "start" }}>
      {stages.map((s, i) => (
        <button key={s.key} onClick={() => onPick(s.key)} style={{ textAlign: "left", cursor: "pointer", fontFamily: "inherit", borderRadius: 8, padding: 14, background: "#fff", borderTop: `10px solid ${ROOF[i]}`, borderLeft: "none", borderRight: "none", borderBottom: "none", boxShadow: "0 6px 16px rgba(0,0,0,.15)" }}>
          <div style={{ fontFamily: "ui-monospace,Menlo,Consolas,monospace", fontWeight: 900, color: "var(--mut)" }}>{String(s.no).padStart(2, "0")}</div>
          <b style={{ fontSize: 17 }}>{s.icon} {s.label}</b>
          <div style={{ fontSize: 14, marginTop: 4, color: "var(--mut)" }}>{s.status === "done" ? "✓ 已完成" : s.status === "doing" ? "▶ 进行中" : "未开始"} · {s.sessions}</div>
        </button>
      ))}
      <button onClick={() => onPick("honor")} style={{ textAlign: "left", cursor: "pointer", fontFamily: "inherit", borderRadius: 8, padding: 14, background: "#FFFBEB", border: "2px solid #FACC15" }}>
        <div style={{ fontSize: 26 }}>🏆</div><b style={{ fontSize: 17 }}>荣誉馆</b>
      </button>
    </div>
  );
}
