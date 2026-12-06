"use client";
import { useEffect, useState } from "react";
import LearnChrome from "@/app/learn/LearnChrome";
import RosterImport from "./RosterImport";
import StudentManager from "./StudentManager";
import ClassStudents from "./ClassStudents";
import KnowledgeAdmin from "./KnowledgeAdmin";
import UsageStats from "./UsageStats";
import ChaoxingAdmin from "./ChaoxingAdmin";
import InterventionAdmin from "./InterventionAdmin";
import EffectPanel from "./EffectPanel";
import ResearchExport from "./ResearchExport";
import TermCourse from "./TermCourse";
import GrowthReports from "./GrowthReports";
import TeachingRecord from "./TeachingRecord";
import ReviewPanel from "./ReviewPanel";
import LlmConfig from "./LlmConfig";
import Timetable from "./Timetable";
import { sidebarAdminTabs } from "@/lib/nav";

// 后台按栏目组织：同类功能合并成一个栏目，栏目内再分小标签；“作品与获奖审核”固定放最后。
// 左侧侧栏已有的栏目不再在这里重复出按钮（见 lib/nav.ts），全部已在侧栏时整条按钮栏隐藏。
// 成效面板、用量统计、研究导出、超星对接已从界面下线，接口与 ?tab= 直达链接保留。
type Part = { key: string; label: string; adminOnly?: boolean };
const GROUPS: { key: string; label: string; parts: Part[]; stack?: boolean; hidden?: boolean }[] = [
  { key: "terms", label: "🗓 学期 · 课表 · 名单", stack: true, parts: [{ key: "terms", label: "① 学期与课程" }, { key: "timetable", label: "② 我的课表" }, { key: "roster", label: "③ 名单导入（学生 / 教师）" }, { key: "classes", label: "④ 班级学生（查看 / 添加 / 删除 / 查重）" }] },
  { key: "growth", label: "📊 学生成长与督导", parts: [{ key: "growth", label: "学生成长报告" }, { key: "interventions", label: "干预督导" }] },
  { key: "record", label: "📘 教学记录与成果", parts: [{ key: "record", label: "教学记录与成果数据" }] },
  { key: "system", label: "⚙️ 账号与系统", parts: [{ key: "students", label: "账号管理" }, { key: "knowledge", label: "知识库" }, { key: "llm", label: "模型配置", adminOnly: true }] },
  { key: "review", label: "🏆 作品与获奖审核", parts: [{ key: "review", label: "作品与获奖审核" }] },
  { key: "legacy", label: "已下线", hidden: true, parts: [{ key: "effect", label: "成效面板" }, { key: "usage", label: "用量统计" }, { key: "research", label: "研究数据导出" }, { key: "chaoxing", label: "超星对接" }] },
];
const groupOf = (k: string) => GROUPS.find((g) => g.key === k || g.parts.some((p) => p.key === k));

export default function AdminConsole({ me }: { me: { id: string; name: string | null; role: string | null } }) {
  const isAdmin = me.role === "admin";
  const [group, setGroup] = useState("terms");
  const [part, setPart] = useState("terms");
  // 支持 /admin?tab=growth 这样的直达链接；旧链接（如 ?tab=roster、?tab=students）自动落到所属栏目
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab") || "";
    const g = groupOf(t);
    if (!g) return;
    setGroup(g.key);
    setPart(g.parts.some((p) => p.key === t) ? t : g.parts[0].key);
    if (g.stack && t !== g.key) setTimeout(() => document.getElementById("part-" + t)?.scrollIntoView({ block: "start" }), 400);
  }, []);
  const pick = (k: string) => { const g = groupOf(k)!; setGroup(g.key); setPart(g.parts[0].key); try { history.replaceState(null, "", `?tab=${g.key}`); } catch { /* 忽略 */ } };
  const role = isAdmin ? "admin" : "teacher";
  const inSide = sidebarAdminTabs(role);
  const shown = GROUPS.filter((g) => !g.hidden && !inSide.includes(g.key));
  const g = groupOf(group)!;
  const parts = g.parts.filter((p) => !p.adminOnly || isAdmin);
  const body = (k: string) => (
    <>
      {k === "terms" && <TermCourse />}
      {k === "timetable" && <Timetable />}
      {k === "roster" && <RosterImport />}
      {k === "classes" && <ClassStudents />}
      {k === "growth" && <GrowthReports />}
      {k === "interventions" && <InterventionAdmin />}
      {k === "record" && <TeachingRecord />}
      {k === "students" && <StudentManager meId={me.id} />}
      {k === "knowledge" && <KnowledgeAdmin />}
      {k === "llm" && isAdmin && <LlmConfig />}
      {k === "review" && <ReviewPanel />}
      {k === "usage" && <UsageStats />}
      {k === "effect" && <EffectPanel />}
      {k === "chaoxing" && <ChaoxingAdmin />}
      {k === "research" && <ResearchExport />}
    </>
  );
  const chip = (on: boolean): React.CSSProperties => ({ padding: "9px 16px", borderRadius: 999, fontSize: 14, fontWeight: on ? 800 : 600, cursor: "pointer", fontFamily: "inherit",
    border: "1px solid " + (on ? "transparent" : "var(--line)"), background: on ? "linear-gradient(120deg,#0891B2,#2F5FD0)" : "var(--card2)", color: on ? "#fff" : "var(--ink)" });
  return (
    <LearnChrome emoji="🛠" title={g.hidden ? "管理后台" : g.label.replace(/^\S+\s/, "")} subtitle={`${me.name || ""} · ${isAdmin ? "管理员" : "教师"}`} wide>
      {shown.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
          {shown.map((x) => <button key={x.key} type="button" onClick={() => pick(x.key)} style={chip(group === x.key)}>{x.label}</button>)}
        </div>
      )}
      {g.stack ? (
        <>
          <nav aria-label="本栏目分区" style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
            {parts.map((p) => <a key={p.key} href={"#part-" + p.key} style={{ ...chip(false), textDecoration: "none", fontSize: 13.5, padding: "6px 14px" }}>{p.label}</a>)}
          </nav>
          <div style={{ display: "grid", gap: 30 }}>
            {parts.map((p) => (
              <section key={p.key} id={"part-" + p.key} style={{ scrollMarginTop: 80, background: "var(--card)", border: "1px solid var(--line)", borderRadius: 18, padding: 18 }}>
                <h2 style={{ fontSize: 19, fontWeight: 900, margin: "0 0 12px" }}>{p.label}</h2>
                {body(p.key)}
              </section>
            ))}
          </div>
        </>
      ) : (
        <>
          {parts.length > 1 && (
            <div role="tablist" style={{ display: "inline-flex", gap: 4, padding: 4, borderRadius: 999, border: "1px solid var(--line)", background: "var(--card)", marginBottom: 18 }}>
              {parts.map((p) => (
                <button key={p.key} type="button" role="tab" aria-selected={part === p.key} onClick={() => setPart(p.key)}
                  style={{ padding: "7px 16px", borderRadius: 999, border: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: part === p.key ? 800 : 600,
                    background: part === p.key ? "linear-gradient(120deg,var(--cyan),var(--violet))" : "transparent", color: part === p.key ? "#fff" : "var(--ink)" }}>{p.label}</button>
              ))}
            </div>
          )}
          {body(parts.some((p) => p.key === part) ? part : parts[0].key)}
        </>
      )}
    </LearnChrome>
  );
}
