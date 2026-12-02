"use client";
// 我的课程：《创新创业基础》44 课时 = 理论 28 + 上机 16，共 22 次课，按“智能体作品生命线”的 9 个阶段排列。
// 阶段状态取自成长档案（由真实记录与教师确认判定）；第 1 次课做证据意识前测，第 2 次课选方向，第 22 次课做后测。
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LearnChrome from "../learn/LearnChrome";
import { Section, C, lift } from "@/components/ui/kit";
import { Tag, api } from "@/components/arena/ui";
import { DirectionPick } from "@/components/archive/shared";
import { STAGES, SESSIONS, HOURS, type Session } from "@/lib/curriculum";
import { REGION_THEMES } from "@/lib/course";

type StageState = { key: string; status: "done" | "doing" | "todo"; at: string | null };
type Archive = { project: { id: string; name: string } | null; stages: StageState[]; tests: { pre: { score: number } | null; post: { score: number } | null } };
type Answer = { session_no: number; item_key: string; answer: string | Record<string, unknown> };
type Me = { role: string; class: string; teachers: number };

const TYPE = { theory: { label: "理论 · BOPPPS", color: lift("#1D4ED8") }, lab: { label: "上机 · PDCA", color: lift("#C2410C") } };

export default function CoursePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [ar, setAr] = useState<Archive | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [open, setOpen] = useState<number>(0);

  const load = useCallback(async () => {
    try {
      const [m, a, ans] = await Promise.all([api<Me>("/api/me/class"), api<Archive>("/api/me/archive"), api<{ items: Answer[] }>("/api/me/answer")]);
      setMe(m); setAr(a); setAnswers(ans.items); setAuthed(true);
      setOpen((o) => o || (STAGES.find((s) => a.stages.find((x) => x.key === s.key)?.status !== "done")?.no ?? 9));
    } catch (e) { if (/未登录/.test((e as Error).message)) setAuthed(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const stState = (key: string) => ar?.stages.find((s) => s.key === key)?.status || "todo";
  const reached = ar?.stages.filter((s) => s.status === "done").length || 0;

  return (
    <LearnChrome title="我的课程" subtitle={`《创新创业基础》· ${HOURS.theory + HOURS.lab} 课时（理论 ${HOURS.theory} + 上机 ${HOURS.lab}）· 22 次课走完一件智能体作品的生命线`}>
      {authed === false && <Section>请先登录，登录后这里会显示你的课程进度。</Section>}
      {authed && ar && (
        <div style={{ display: "grid", gap: 14 }}>
          <Section>
            <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
              <div><div style={{ fontSize: 14, color: "var(--mut)" }}>我的班级</div><b style={{ fontSize: 16 }}>{me?.class || "未分班"}</b></div>
              <div><div style={{ fontSize: 14, color: "var(--mut)" }}>贯穿项目</div>{ar.project ? <b style={{ fontSize: 16 }}>{ar.project.name}</b> : <Link href="/studio" style={{ color: lift(C.accent), fontSize: 15 }}>第 5 次课组队立项后在项目工作台新建 →</Link>}</div>
              <div style={{ flex: "1 1 280px" }}>
                <div style={{ fontSize: 14, color: "var(--mut)", marginBottom: 6 }}>生命线 {reached} / 9</div>
                <div style={{ display: "flex", gap: 4 }}>
                  {STAGES.map((s) => { const st = stState(s.key); return <span key={s.key} title={s.label} style={{ flex: 1, height: 12, borderRadius: 6, background: st === "done" ? s.color : st === "doing" ? s.color + "66" : "var(--line)" }} />; })}
                </div>
              </div>
              <Link href="/me/archive" style={{ marginLeft: "auto", textDecoration: "none", fontWeight: 700, fontSize: 15, color: "#fff", background: C.primary, padding: "10px 18px", borderRadius: 10 }}>我的成长档案 →</Link>
            </div>
          </Section>

          {STAGES.map((stage) => {
            const st = stState(stage.key), on = open === stage.no;
            const list = SESSIONS.filter((s) => s.stage === stage.key);
            return (
              <div key={stage.key} style={{ background: "var(--card)", border: `1px solid ${on ? stage.color : "var(--line)"}`, borderRadius: 14, boxShadow: "var(--shadow)", overflow: "hidden" }}>
                <button onClick={() => setOpen(on ? 0 : stage.no)} style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", background: `linear-gradient(90deg, ${stage.color}1A, transparent 70%)`, border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left", color: "var(--ink)" }}>
                  <span style={{ width: 38, height: 38, borderRadius: 19, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 17, background: st === "done" ? stage.color : "var(--card2)", color: st === "done" ? "#fff" : lift(stage.color), border: `2px solid ${stage.color}` }}>{st === "done" ? "✓" : stage.no}</span>
                  <span style={{ flex: 1 }}>
                    <b style={{ fontSize: 17 }}>{stage.icon} {stage.label}</b>
                    <span style={{ fontSize: 14.5, color: "var(--mut)", marginLeft: 10 }}>{stage.goal}</span>
                  </span>
                  <Tag color={stage.color}>第 {list[0].no}{list.length > 1 ? `–${list[list.length - 1].no}` : ""} 次课</Tag>
                  <Tag color={st === "done" ? C.ok : st === "doing" ? C.primary : "#475569"}>{st === "done" ? "已完成" : st === "doing" ? "进行中" : "未开始"}</Tag>
                </button>
                {on && (
                  <div style={{ padding: "6px 18px 18px", display: "grid", gap: 10 }}>
                    <div style={{ fontSize: 14.5, color: "var(--mut)" }}>完成标志：{stage.doneWhen}</div>
                    {list.map((s) => <SessionCard key={s.no} s={s} color={stage.color} ar={ar} answers={answers} onSaved={load} />)}
                  </div>
                )}
              </div>
            );
          })}

          <Section title="选题方向参考（区域产业）">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 10 }}>
              {REGION_THEMES.map((t) => (
                <div key={t.key} style={{ borderRadius: 12, padding: 12, border: "1px solid var(--line)", background: "var(--card2)" }}>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{t.icon} {t.label}</div>
                  <div style={{ fontSize: 14.5, color: "var(--mut)", marginTop: 4, lineHeight: 1.6 }}>{t.hint}</div>
                </div>
              ))}
            </div>
          </Section>
        </div>
      )}
    </LearnChrome>
  );
}

function SessionCard({ s, color, ar, answers, onSaved }: { s: Session; color: string; ar: Archive; answers: Answer[]; onSaved: () => void }) {
  const t = TYPE[s.type];
  return (
    <div style={{ borderRadius: 12, border: `1px solid ${s.open ? C.orange : color + "44"}`, padding: 14, background: s.open ? "color-mix(in srgb, #EA580C 16%, transparent)" : "var(--card2)" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <b style={{ fontSize: 16, color: lift(color) }}>第 {s.no} 次</b>
        <Tag color={t.color}>{t.label}</Tag>
        {s.open && <Tag color={C.orange}>★ 公开课</Tag>}
        <b style={{ fontSize: 16 }}>{s.title}</b>
        <Link href={`/course/${s.no}`} style={{ marginLeft: "auto", fontSize: 15, fontWeight: 700, color: "#fff", background: color, textDecoration: "none", borderRadius: 999, padding: "6px 16px" }}>进入本次课 →</Link>
      </div>
      <div style={{ fontSize: 14.5, color: "var(--mut)", marginTop: 6 }}>📌 本次留下：{s.outputs}{s.link && <> · <Link href={s.link.href} style={{ color: lift(color) }}>{s.link.label} →</Link></>}</div>
      {s.test && <div style={{ fontSize: 14.5, marginTop: 6, color: (s.test === "pre" ? ar.tests.pre : ar.tests.post) ? C.ok : C.orange }}>{(s.test === "pre" ? ar.tests.pre : ar.tests.post) ? `✓ 证据意识${s.test === "pre" ? "前测" : "后测"}已完成：${(s.test === "pre" ? ar.tests.pre : ar.tests.post)!.score} 分` : `本次课要做证据意识${s.test === "pre" ? "前测" : "后测"}，进入本次课完成`}</div>}
      {s.no === 2 && <DirectionPick saved={answers.find((a) => a.session_no === 2 && a.item_key === "direction")?.answer as never} onSaved={onSaved} />}
    </div>
  );
}
