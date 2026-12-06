"use client";
// 本体拼图 · 分组对抗（课堂游戏主持页，可投屏）：按小组情景开局 → 4 轮计时（找对象 / 连关系 / 定动作 / 交叉质询）→ 按规则加分。
// 情景卡不是抽的：来自各组组长组队后写的项目情景；没写的组推荐宝鸡本地产业、文旅、农业、社会服务、教育情景（标明“推荐”）。
// 计分板只存本浏览器（课堂反馈，不入库、不进平台计分）。深色底上全部用色块 + 浅色字，投屏看得清。
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LearnChrome from "../../learn/LearnChrome";
import { box } from "@/components/arena/ui";
import { recommendFor } from "@/lib/baoji-scenarios";

const GROUPS = 8;
const COLORS = ["#38D6FF", "#A78BFA", "#FF8BD1", "#4ADE80", "#FFB86B", "#6FA8FF", "#F472B6", "#FACC15"];

const ROUNDS = [
  { key: "r1", name: "① 找对象", min: 8, color: "#0891B2", task: "列出至少 5 个对象类型（如 客户、订单、机床），每个写 2 个属性。每个对象都要指着本组情景卡上的一句话说明“为什么需要它”。" },
  { key: "r2", name: "② 连关系", min: 8, color: "#7C3AED", task: "画出至少 5 条关系，写清方向与基数（一对一 / 一对多 / 多对多），例如“机床 1—多 缺陷记录”。" },
  { key: "r3", name: "③ 定动作", min: 7, color: "#D97706", task: "写 3 个动作（如 判定缺陷、发起退货、确认授权），每个标明哪一步“AI 执行”、哪一步“人判断”。" },
  { key: "r4", name: "④ 交叉质询", min: 10, color: "#DB2777", task: "别组从问题卡选一题：本组沿着图上的关系一步步找到答案。走不通，说明图上缺对象或缺关系。" },
];

// 交叉质询问题卡：通用于任何情景
const QUESTIONS = [
  "情景里最主要的用户是谁？他每天要完成的一件事，在你们图上要经过哪几个对象？",
  "情景里提到的那个问题，要沿哪条关系才能查到原因？",
  "哪个动作必须由人来判断？如果交给 AI 执行，可能出什么错？",
];

const RUBRIC: [string, string, string][] = [
  ["能指出情景依据的对象", "+2 / 个", "#22D3EE"], ["方向与基数正确的关系", "+1 / 条", "#A78BFA"], ["人判断 / AI 执行分工清楚的动作", "+2 / 个", "#FBBF24"],
  ["质询时沿关系答对", "+3", "#4ADE80"], ["质询中发现对方缺口", "+2（给提问组）", "#F472B6"], ["没有依据、凭空想象的对象", "0", "#94A3B8"],
];

type Card = { group_no: number; title: string; scenario: string; source: "student" | "reco"; field?: string; members: number };
type Group = { group_no: number; name: string; scenario: string; members: number };
const LS = "ontology_game_v2";

export default function OntologyGame() {
  const [cards, setCards] = useState<Card[]>([]);
  const [klass, setKlass] = useState("");
  const [classes, setClasses] = useState<string[]>([]);
  const [scores, setScores] = useState<number[]>(Array(GROUPS).fill(0));
  const [round, setRound] = useState(0);
  const [left, setLeft] = useState(ROUNDS[0].min * 60);
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState("");

  // 情景卡：每组用组长写的情景；没建组或没写情景的，推荐宝鸡本地情景
  const load = useCallback(async (k = "") => {
    const r = await fetch(`/api/teacher/scenarios${k ? `?class=${encodeURIComponent(k)}` : ""}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error || "读取小组情景失败"); return; }
    setKlass(j.class || ""); setClasses(j.classes || []);
    const byNo = new Map<number, Group>((j.groups as Group[]).map((g) => [g.group_no, g]));
    setCards(Array.from({ length: GROUPS }, (_, i) => {
      const n = i + 1, g = byNo.get(n);
      if (g?.scenario) return { group_no: n, title: g.name, scenario: g.scenario, source: "student", members: g.members };
      const r = recommendFor(n);
      return { group_no: n, title: g ? `${g.name}（情景待写）` : r.title, scenario: r.scenario, source: "reco", field: r.field, members: g?.members || 0 };
    }));
  }, []);
  useEffect(() => { load(); }, [load]);

  // 计分板只存本机浏览器（课堂反馈用），读写失败不影响使用
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(LS) || "null"); if (Array.isArray(s?.scores)) { setScores(s.scores); setRound(s.round || 0); setLeft((ROUNDS[s.round || 0]?.min || 8) * 60); } } catch { /* 忽略 */ } }, []);
  useEffect(() => { try { localStorage.setItem(LS, JSON.stringify({ scores, round })); } catch { /* 忽略 */ } }, [scores, round]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft((x) => { if (x <= 1) { setRunning(false); return 0; } return x - 1; }), 1000);
    return () => clearInterval(t);
  }, [running]);

  function start() { setScores(Array(GROUPS).fill(0)); setRound(0); setLeft(ROUNDS[0].min * 60); setRunning(false); load(klass); }
  function goRound(i: number) { setRound(i); setLeft(ROUNDS[i].min * 60); setRunning(false); }
  const add = (i: number, d: number) => setScores((s) => s.map((v, k) => (k === i ? Math.max(0, v + d) : v)));
  const r = ROUNDS[round];
  const written = cards.filter((c) => c.source === "student").length;

  return (
    <LearnChrome emoji="🧩" title="本体拼图 · 分组对抗" subtitle="35 分钟课堂游戏：用本组项目情景画本体，按依据计分" wide>
      <div style={{ ...box, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 12 }}>
        {classes.length > 1 && (
          <select aria-label="选择班级" value={klass} onChange={(e) => load(e.target.value)} style={{ padding: "8px 12px", borderRadius: 10, background: "var(--card2)", color: "var(--ink)", border: "1px solid var(--line)", fontFamily: "inherit", fontSize: 15 }}>
            {classes.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        )}
        <button onClick={start} style={btn("#0E7490")}>▶ 按小组情景开局</button>
        <span style={{ fontSize: 15, color: "var(--ink)" }}>
          <b style={{ color: "#15803D" }}>{written}</b> 组用自己写的情景 · <b style={{ color: "#B45309" }}>{GROUPS - written}</b> 组用推荐情景
        </span>
        <Link href="/learn/ontology" style={{ fontSize: 15, color: "#0E7490" }}>学生工具：本体实验室 →</Link>
        <span style={{ marginLeft: "auto", fontSize: 14, color: "var(--mut)" }}>计分板只存在这台电脑，不进入平台计分</span>
      </div>
      {err && <div style={{ color: "#DC2626", fontSize: 15, marginBottom: 10 }}>{err}</div>}

      {/* 轮次与计时：浅色卡片上的色块 */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "stretch", marginBottom: 12 }}>
        {ROUNDS.map((x, i) => {
          const on = i === round;
          return (
            <button key={x.key} onClick={() => goRound(i)} style={{ flex: "1 1 200px", textAlign: "left", cursor: "pointer", fontFamily: "inherit", borderRadius: 14, padding: "12px 14px", color: "var(--ink)",
              background: on ? `linear-gradient(${x.color}30, ${x.color}30), #fff` : `linear-gradient(${x.color}12, ${x.color}12), #F8FAFD`, border: `${on ? 2 : 1}px solid ${on ? x.color : x.color + "55"}`, boxShadow: on ? `0 0 0 3px ${x.color}22` : "none" }}>
              <div style={{ fontWeight: 900, fontSize: 16, color: x.color }}>{x.name} · {x.min} 分钟</div>
              <div style={{ fontSize: 14.5, lineHeight: 1.65, marginTop: 4, color: "var(--ink)" }}>{x.task}</div>
            </button>
          );
        })}
      </div>
      <div style={{ ...box, display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap", borderColor: r.color, marginBottom: 12 }}>
        <span style={{ fontSize: 16, fontWeight: 900, color: r.color }}>{r.name}</span>
        <span style={{ fontFamily: "Consolas,monospace", fontSize: 46, fontWeight: 900, color: left <= 60 ? "#DC2626" : "var(--ink)" }}>{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</span>
        <button onClick={() => setRunning((v) => !v)} style={btn(running ? "#B91C1C" : "#15803D")}>{running ? "暂停" : "开始计时"}</button>
        <button onClick={() => { setLeft(r.min * 60); setRunning(false); }} style={btn("#475569")}>重置</button>
        {round < ROUNDS.length - 1 && <button onClick={() => goRound(round + 1)} style={btn("#2F5FD0")}>下一轮 →</button>}
      </div>

      {/* 情景卡：每组一张，色块 + 浅色字 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,300px),1fr))", gap: 12 }}>
        {cards.map((c, i) => {
          const col = COLORS[i];
          return (
            <div key={c.group_no} style={{ borderRadius: 16, padding: "14px 16px", background: `linear-gradient(160deg, ${col}2A, ${col}0D), #F8FAFD`, border: `1px solid ${col}66`, borderLeft: `6px solid ${col}`, display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontFamily: "Consolas,monospace", fontWeight: 900, fontSize: 15, padding: "2px 10px", borderRadius: 999, background: col, color: "#0B0B24" }}>第 {c.group_no} 组</span>
                <b style={{ flex: 1, fontSize: 16.5, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.title}</b>
                <b style={{ fontFamily: "Consolas,monospace", fontSize: 26, color: col }}>{scores[i]}</b>
              </div>
              <div style={{ fontSize: 15, lineHeight: 1.7, color: "var(--ink)" }}>{c.scenario}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginTop: "auto" }}>
                <span style={{ fontSize: 13, fontWeight: 700, padding: "2px 10px", borderRadius: 999, background: c.source === "student" ? "rgba(74,222,128,.18)" : "rgba(255,184,107,.18)", color: c.source === "student" ? "#15803D" : "#B45309" }}>
                  {c.source === "student" ? `组长填写 · ${c.members} 人` : `推荐 · 本地${c.field}`}
                </span>
                <span style={{ flex: 1 }} />
                <span style={{ display: "inline-flex", gap: 4 }}>
                  {[1, 2, 3].map((d) => <button key={d} onClick={() => add(i, d)} style={mini}>+{d}</button>)}
                  <button onClick={() => add(i, -1)} style={mini}>−1</button>
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))", gap: 12, marginTop: 12 }}>
        <div style={box}>
          <b style={{ fontSize: 16 }}>计分规则（只认依据）</b>
          <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
            {RUBRIC.map(([t, p, c]) => (
              <div key={t} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 15, padding: "6px 10px", borderRadius: 10, background: `linear-gradient(${c}18, ${c}18), #F8FAFD`, border: `1px solid ${c}44` }}>
                <span style={{ flex: 1, color: "var(--ink)" }}>{t}</span><b style={{ color: c }}>{p}</b>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 14.5, color: "var(--mut)", marginTop: 10, lineHeight: 1.7 }}>收尾 3 分钟：每组说一句“我们的图上，哪一步必须由人来判断？为什么？”——这就是“人判断 / AI 执行”。</div>
        </div>
        <div style={{ ...box, opacity: round === 3 ? 1 : 0.7 }}>
          <b style={{ fontSize: 16 }}>问题卡（交叉质询用）</b>
          <div style={{ display: "grid", gap: 6, marginTop: 10 }}>
            {QUESTIONS.map((q, k) => (
              <div key={q} style={{ fontSize: 15, lineHeight: 1.65, padding: "8px 12px", borderRadius: 10, background: "rgba(244,114,182,.12)", border: "1px solid rgba(244,114,182,.35)", color: "var(--ink)" }}>
                <b style={{ color: "#BE185D", marginRight: 8 }}>Q{k + 1}</b>{q}
              </div>
            ))}
          </div>
          <div style={{ fontSize: 14, color: "var(--mut)", marginTop: 8 }}>没写情景的组：组长可在“我的项目 → 管理小组”里写本组情景，下次开局自动换成自己的。</div>
        </div>
      </div>
    </LearnChrome>
  );
}

const btn = (c: string): React.CSSProperties => ({ padding: "9px 18px", borderRadius: 10, border: "none", fontWeight: 800, fontSize: 15, cursor: "pointer", fontFamily: "inherit", background: c, color: "#fff" });
const mini: React.CSSProperties = { padding: "3px 9px", borderRadius: 8, border: "1px solid var(--line)", background: "rgba(255,255,255,.08)", color: "var(--ink)", cursor: "pointer", fontFamily: "inherit", fontSize: 14.5 };
