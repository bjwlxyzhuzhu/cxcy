"use client";
import { useEffect, useState } from "react";
import LearnChrome from "@/app/learn/LearnChrome";
import RosterImport from "./RosterImport";
import StudentManager from "./StudentManager";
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
import { sidebarAdminTabs } from "@/lib/nav";

// 后台按“先设课 → 再导名单 → 看成长 → 审核 → 成果”的顺序排列；第二行是日常管理。
// 左侧侧栏已有的项不再在这里重复出按钮（见 lib/nav.ts），全部已在侧栏时整条按钮栏隐藏。
// 成效面板、用量统计、研究导出、超星对接已从界面下线（hidden），接口与 ?tab= 直达链接保留。
const TABS = [
  { key: "terms", label: "🗓 学期与课程", row: 1 },
  { key: "roster", label: "📋 名单导入（学生 / 教师）", row: 1 },
  { key: "growth", label: "📊 学生成长报告", row: 1 },
  { key: "review", label: "🏆 作品与获奖审核", row: 1 },
  { key: "record", label: "📘 教学记录与成果数据", row: 1 },
  { key: "students", label: "👥 账号管理", row: 2 },
  { key: "llm", label: "🔑 模型配置", row: 2, adminOnly: true },
  { key: "interventions", label: "🦉 干预督导", row: 2 },
  { key: "effect", label: "📈 成效面板", row: 2, hidden: true },
  { key: "usage", label: "📊 用量统计", row: 2, hidden: true },
  { key: "knowledge", label: "📚 知识库", row: 2 },
  { key: "research", label: "📦 研究数据导出", row: 2, hidden: true },
  { key: "chaoxing", label: "🔗 超星对接", row: 2, hidden: true },
] as const;
type TabKey = typeof TABS[number]["key"];

export default function AdminConsole({ me }: { me: { id: string; name: string | null; role: string | null } }) {
  const [tab, setTab] = useState<TabKey>("terms");
  // 支持 /admin?tab=growth 这样的直达链接
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && TABS.some((x) => x.key === t)) setTab(t as TabKey);
  }, []);
  const pick = (k: TabKey) => { setTab(k); try { history.replaceState(null, "", `?tab=${k}`); } catch { /* 忽略 */ } };
  const role = me.role === "admin" ? "admin" : "teacher";
  const inSide = sidebarAdminTabs(role);
  const shown = TABS.filter((t) => !("hidden" in t && t.hidden) && !("adminOnly" in t && t.adminOnly && me.role !== "admin") && !inSide.includes(t.key));
  return (
    <LearnChrome emoji="🛠" title="管理后台" subtitle={`${me.name || ""} · ${me.role === "admin" ? "管理员" : "教师"}`} wide>
      {shown.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 22 }}>
          {shown.map((t) => {
            const on = tab === t.key;
            return (
              <button key={t.key} onClick={() => pick(t.key)}
                style={{ padding: "9px 16px", borderRadius: 999, fontSize: 14, fontWeight: on ? 800 : 600, cursor: "pointer", fontFamily: "inherit",
                  border: "1px solid " + (on ? "rgba(34,211,238,.6)" : "var(--line)"),
                  background: on ? "rgba(34,211,238,.16)" : "var(--card2)", color: on ? "var(--cyan)" : "var(--ink)" }}>
                {t.label}
              </button>
            );
          })}
        </div>
      )}
      {tab === "terms" && <TermCourse />}
      {tab === "roster" && <RosterImport />}
      {tab === "growth" && <GrowthReports />}
      {tab === "review" && <ReviewPanel />}
      {tab === "record" && <TeachingRecord />}
      {tab === "students" && <StudentManager meId={me.id} />}
      {tab === "llm" && me.role === "admin" && <LlmConfig />}
      {tab === "knowledge" && <KnowledgeAdmin />}
      {tab === "usage" && <UsageStats />}
      {tab === "effect" && <EffectPanel />}
      {tab === "interventions" && <InterventionAdmin />}
      {tab === "chaoxing" && <ChaoxingAdmin />}
      {tab === "research" && <ResearchExport />}
    </LearnChrome>
  );
}
