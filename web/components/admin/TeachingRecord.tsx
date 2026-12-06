"use client";
// 课程教学记录（管理端）：八项成果数据（可导出）、22 次课教学设计、授课打点时间轴、教学成效统计。全部来自课程表与数据库真实记录。
import { useEffect, useState } from "react";
import { LESSON_MARKS } from "@/lib/course";
import { SESSIONS, HOURS, STAGES, stageOf, AWARD_LEVEL_LABEL } from "@/lib/curriculum";
import { contentOf } from "@/lib/session-content";
import { extraOf, AI_SCENES } from "@/lib/session-extra";
import { Bars, Insight, C } from "@/components/ui/kit";
import { downloadCsv } from "./csv";
import type { Outcomes } from "@/lib/outcomes";
import { MODEL } from "@/lib/model";
import { IDEOLOGY, IDEOLOGY_GOAL } from "@/lib/ideology";

type Lesson = { id: string; class: string; unit_no: number; started_at: string; ended_at: string | null; marks: { key: string; label: string; at: string }[] };
type Data = { scope: string; at: string; lessons: Lesson[]; stepReach: number[]; outcomes: Outcomes; abilities: { key: string; label: string; avg: number }[]; stats: Record<string, number | null> };

const card: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 16, background: "var(--card)", padding: 16 };
const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontSize: 13.5, color: "var(--mut)", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: "8px 10px", borderBottom: "1px solid var(--line)", verticalAlign: "top", lineHeight: 1.6, fontSize: 14 };
const sub: React.CSSProperties = { fontSize: 13, color: "var(--mut)", marginTop: 3 };
const exportBtn: React.CSSProperties = { fontSize: 14, fontWeight: 700, background: "var(--card)", border: "1px solid #1E3A8A", color: `color-mix(in srgb, #5B4BDB, #fff var(--lift, 0%))`, borderRadius: 8, padding: "4px 12px", cursor: "pointer", fontFamily: "inherit", marginLeft: "auto" };
const mmss = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

export default function TeachingRecord() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState("");
  useEffect(() => { fetch("/api/admin/teaching-record").then(async (r) => { const j = await r.json(); if (r.ok) setD(j); else setErr(j.error || String(r.status)); }).catch(() => setErr("加载失败")); }, []);
  const s = d?.stats || {};
  const v = (k: string, suf = "") => (s[k] === null || s[k] === undefined ? "暂无" : `${s[k]}${suf}`);
  const timeline = (l: Lesson) => {
    const t0 = Date.parse(l.started_at), end = l.ended_at ? Date.parse(l.ended_at) : Date.now();
    return l.marks.map((m, i) => `${mmss(Date.parse(m.at) - t0)}–${mmss((l.marks[i + 1] ? Date.parse(l.marks[i + 1].at) : end) - t0)} ${m.label}`).join("\n");
  };

  if (err) return <div style={{ ...card, color: `color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))` }}>{err}</div>;
  return (
    <div style={{ display: "grid", gap: 14 }}>
      <div style={{ fontSize: 14, color: "var(--mut)" }}>统计范围：{d?.scope || "…"} · 截至 {d ? new Date(d.at).toLocaleString("zh-CN", { hour12: false }) : "…"} · 全部来自数据库真实记录</div>

      <ModelCard />
      {d && <ProfilePanel o={d.outcomes} />}
      {d && <OutcomePanel o={d.outcomes} scope={d.scope} />}

      <div style={card}>
        <b style={{ fontSize: 15 }}>教学成效统计</b>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 8, marginTop: 10 }}>
          {[["参与学生", v("students", " 人")], ["学生项目", v("projects", " 个")], ["已认证证据", v("evidence", " 条")], ["带用户原话的证据", v("quotes", " 条")], ["挂证据的决策", v("decisions", " 条")],
            ["发布 V0.2 的项目", v("versions2", " 个")], ["证伪并修正的假设", v("falsified", " 条")], ["教师确认的现实验证", v("verified", " 条")], ["AI 使用次数", v("aiUses", " 次")],
            ["学生核对认证", v("certifies", " 次")], ["驳回 AI 草稿", v("rejects", " 次")], ["干预卡回应率", v("cardRate", "%")]].map(([l, x]) => (
            <div key={l} style={{ borderRadius: 12, padding: 10, border: "1px solid var(--line)" }}><div style={{ fontSize: 13.5, color: "var(--mut)" }}>{l}</div><div style={{ fontSize: 18, fontWeight: 900 }}>{x}</div></div>
          ))}
        </div>
        <div style={{ fontSize: 14, marginTop: 10, lineHeight: 1.8 }}>
          对局中引用证据的比例：第 {v("roundFirst")} 轮 {v("citeFirst", "%")} → 第 {v("roundLast")} 轮 {v("citeLast", "%")}
          <br />五力（各项目平均条数）：{d?.abilities.map((a) => `${a.label} ${a.avg}`).join(" · ") || "暂无"}
        </div>
      </div>

      <div style={{ ...card, padding: 0, overflowX: "auto" }}>
        <div style={{ padding: "14px 16px 4px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <b style={{ fontSize: 15 }}>教学设计 · {HOURS.theory + HOURS.lab} 课时 {SESSIONS.length} 次课（理论 {HOURS.theory} + 上机 {HOURS.lab}）贯穿一件智能体作品的生命线</b>
          <button style={exportBtn} onClick={() => downloadCsv("22次课教学设计", [["次", "课型", "生命线阶段", "课题", "教学方法", "课前", "本次目标", "课后", "课程思政", "核心观点", "留下的学习数据", "完成人数"],
            ...SESSIONS.map((x) => { const ct = contentOf(x.no), ex = extraOf(x.no); return [x.no, x.type === "lab" ? "上机" : "理论", stageOf(x.stage)?.label, x.title + (x.open ? "（公开课）" : ""), x.type === "lab" ? "PDCA 闯关" : "BOPPPS", ex?.pre, ct?.goals.join("；"), ex?.post, ex?.values, ct?.core, x.outputs, d?.outcomes.participation.perSession.find((p) => p.no === x.no)?.done ?? ""]; })])}>导出 CSV</button>
          <button style={{ ...exportBtn, marginLeft: 0 }} onClick={() => downloadCsv("课程思政融入图谱（演知思政格式）", [["课程思政目标", IDEOLOGY_GOAL], [], ["编号", "课次", "知识点（专业知识关联）", "思政元素", "关联 FDE 项目", "案例 / 决策情境", "融入方式", "检测题 / 思考题", "来源"],
            ...IDEOLOGY.map((r) => [`K${String(r.no).padStart(2, "0")}`, `第 ${r.no} 次 · ${SESSIONS.find((x) => x.no === r.no)?.title || ""}`, r.knowledge, r.element, r.project, r.scene, r.method, r.question, r.source])])}>导出课程思政融入图谱</button>
          <button style={{ ...exportBtn, marginLeft: 0 }} onClick={() => downloadCsv("AI应用标注表（教案课件用）", [["次", "课题", "环节", "AI 工具", "对应情境", "设计目的", "操作流程", "预期效果"],
            ...SESSIONS.flatMap((x) => (extraOf(x.no)?.ai || []).map((u) => [x.no, x.title, u.phase, u.tool, u.scene, u.purpose, u.steps, u.expect]))])}>导出 AI 应用标注表</button>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 960 }}>
          <thead><tr>{["次", "课型", "阶段", "课题", "本次目标", "课程思政", "核心观点", "完成人数"].map((h) => <th key={h} style={th}>{h}</th>)}</tr></thead>
          <tbody>
            {SESSIONS.map((x) => { const st = stageOf(x.stage)!, ct = contentOf(x.no); return (
              <tr key={x.no} style={{ background: x.open ? "var(--card2)" : undefined }}>
                <td style={{ ...td, color: st.color, fontWeight: 900 }}>{x.no}</td>
                <td style={td}>{x.type === "lab" ? "上机 · PDCA" : "理论 · BOPPPS"}</td>
                <td style={td}>{st.icon} {st.label}</td>
                <td style={{ ...td, fontWeight: 700 }}>{x.title}{x.open && <div style={{ color: C.orange, fontSize: 13 }}>★ 公开课</div>}<div style={sub}>留下：{x.outputs}</div></td>
                <td style={td}>{ct?.goals.map((g) => <div key={g}>· {g}</div>)}</td>
                <td style={td}>{extraOf(x.no)?.values}</td>
                <td style={td}>{ct?.core}</td>
                <td style={{ ...td, textAlign: "center" }}>{d ? (() => { const ps = d.outcomes.participation.perSession.find((p) => p.no === x.no); return `${ps?.done ?? 0} / ${d.outcomes.students}${ps?.offline ? `（线下补录 ${ps.offline}）` : ""}`; })() : "…"}</td>
              </tr>); })}
          </tbody>
        </table>
      </div>

      <div style={card}>
        <b style={{ fontSize: 15 }}>授课记录与环节时间轴</b>
        <span style={{ fontSize: 13.5, color: "var(--mut)", marginLeft: 8 }}>在授课工作台上课时按环节打点生成</span>
        {d?.lessons.length === 0 && <div style={{ fontSize: 14.5, color: "var(--mut)", marginTop: 8 }}>还没有授课记录。</div>}
        <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
          {d?.lessons.map((l) => (
            <div key={l.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 14.5 }}>
                <b>第 {l.unit_no} 次课 · {SESSIONS.find((x) => x.no === l.unit_no)?.title || ""}</b><span style={{ color: "var(--mut)" }}>{l.class || "未指定班级"} · {new Date(l.started_at).toLocaleString("zh-CN", { hour12: false })}</span>
                {!l.ended_at && <span style={{ color: `color-mix(in srgb, #B45309, #fff var(--lift, 0%))` }}>上课中</span>}
                <button onClick={async () => { try { await navigator.clipboard.writeText(timeline(l)); setCopied(l.id); setTimeout(() => setCopied(""), 1500); } catch { /* 忽略 */ } }}
                  style={{ marginLeft: "auto", fontSize: 13.5, background: "none", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)", cursor: "pointer", padding: "2px 8px", fontFamily: "inherit" }}>{copied === l.id ? "已复制" : "复制时间轴"}</button>
              </div>
              <div style={{ display: "flex", height: 12, borderRadius: 4, overflow: "hidden", marginTop: 4 }}>
                {l.marks.map((m, i) => {
                  const end = l.ended_at ? Date.parse(l.ended_at) : Date.now();
                  const w = (l.marks[i + 1] ? Date.parse(l.marks[i + 1].at) : end) - Date.parse(m.at);
                  return <div key={i} title={m.label} style={{ flex: Math.max(1, w), minWidth: 2, background: LESSON_MARKS.find((x) => x.key === m.key)?.color || "#64748b" }} />;
                })}
              </div>
              <pre style={{ fontSize: 13, color: "var(--mut)", margin: "4px 0 0", whiteSpace: "pre-wrap", fontFamily: "monospace" }}>{timeline(l)}</pre>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const v = (x: number | null | undefined, suf = "") => (x === null || x === undefined ? "暂无" : `${x}${suf}`);

/** 八项成果数据（重构方案第九节）：每项一句话 + 数字，可导出 CSV 用于参赛材料 */
function OutcomePanel({ o, scope }: { o: Outcomes; scope: string }) {
  const awardTxt = o.longTerm.awards.length ? o.longTerm.awards.map((a) => `${AWARD_LEVEL_LABEL[a.level] || a.level} ${a.n} 项`).join("、") : "暂无";
  const items: [string, string, string][] = [
    ["1 证据意识前测 → 后测", `${v(o.test.pre, " 分")} → ${v(o.test.post, " 分")}`, `第 1 次课与第 22 次课都作答的 ${o.test.paired} 人（前测 ${o.test.preAll} 人、后测 ${o.test.postAll} 人）；课堂小测配对 ${o.test.quizPairs} 人次：${v(o.test.quizPre)} → ${v(o.test.quizPost)}`],
    ["2 五力增值（各项目平均条数）", o.abilities.map((a) => `${a.label} ${a.base}→${a.now}`).join("；") || "暂无", `基线：${new Date(o.baseline).toLocaleDateString("zh-CN")}（开课第 2 周末）`],
    ["3 生命线完成度", `平均完成 ${o.students ? Math.round((o.lifecycle.reachedDist.reduce((s, n, k) => s + n * k, 0) / o.students) * 10) / 10 : 0} / 9 个阶段`, STAGES.map((s, i) => `${s.label} ${o.lifecycle.stageDone[i]}`).join("、")],
    ["4 作品迭代", `作品 ${o.works.works} 个 · 版本 ${o.works.versions} 个 · 已部署 ${o.works.deployed} 个`, `平均每个作品 ${v(o.works.perWork)} 个版本；教师确认的真实用户 ${o.works.realUsers} 人；FDE 任务书 ${o.fde.briefs} 份，验收通过 ${o.fde.accepted} 份；同伴有效点评 ${o.fde.peerReviews} 条（被采纳 ${o.fde.peerAdopted}）`],
    ["5 假设修正与验证", `PDCA ${o.iterate.pdcaRounds} 轮（完成 ${o.iterate.pdcaDone}）`, `检查结论：达成 ${o.iterate.achieved}、证伪 ${o.iterate.notAchieved}、证据不足 ${o.iterate.insufficient}；对局证伪 ${o.iterate.falsified}、现实验证 ${o.iterate.verified}；引用证据比例 ${v(o.iterate.citeFirst, "%")} → ${v(o.iterate.citeLast, "%")}`],
    ["6 人机协同（人判断、AI 执行）", `驳回 AI 草稿占比 ${v(o.humanAi.rejectRate, "%")}`, `AI 自动审核备案 ${o.humanAi.aiVerified} 条、拦下待处理 ${o.humanAi.aiHeld} 条、被驳回 ${o.humanAi.aiRejected} 条；学生核对认证 ${o.humanAi.certifies} 次、驳回 ${o.humanAi.rejects} 次；AI 使用 ${o.humanAi.aiUses} 次；AI 使用申报 ${o.integrity.declares} 份（未用 AI ${o.integrity.noAi} 份）；小创生成草稿 ${o.assist.total} 份，学生核对后采用 ${o.assist.adopted}、不采用 ${o.assist.rejected}、待判断 ${o.assist.pending}`],
    ["7 参与率", `人均学习记录 ${o.participation.perStudent} 条`, `22 次课完成人数：${o.participation.perSession.map((p) => p.done).join(" / ")}`],
    ["8 长期成果（教师审核）", `参赛 ${o.longTerm.entries} 项 · 获奖 ${o.longTerm.awards.reduce((s, a) => s + a.n, 0)} 项`, `获奖级别：${awardTxt}（只进档案，不计入课程成绩）；产业导师现场点评 ${o.fde.mentorReviews} 条（组长当场记录）`],
  ];
  return (
    <div style={{ border: "2px solid #1E3A8A33", borderRadius: 16, background: "var(--card)", padding: 16 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
        <b style={{ fontSize: 17 }}>八项成果数据</b>
        <span style={{ fontSize: 14, color: "var(--mut)" }}>{scope} · 学生 {o.students} 人 · 项目 {o.projects} 个 · 全部可追溯到平台记录</span>
        <button style={exportBtn} onClick={() => downloadCsv("八项成果数据", [["指标", "结果", "说明"], ...items, [], ["统计范围", scope, `截至 ${new Date().toLocaleString("zh-CN", { hour12: false })}`]])}>导出 CSV</button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 10 }}>
        {items.map(([k, r, n]) => (
          <div key={k} style={{ borderRadius: 12, padding: 12, border: "1px solid var(--line)", background: "var(--card2)" }}>
            <div style={{ fontSize: 14, color: "var(--mut)" }}>{k}</div>
            <div style={{ fontSize: 17, fontWeight: 800, color: `color-mix(in srgb, #5B4BDB, #fff var(--lift, 0%))`, margin: "2px 0" }}>{r}</div>
            <div style={{ fontSize: 13.5, color: "var(--mut)", lineHeight: 1.6 }}>{n}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,360px),1fr))", gap: 14, marginTop: 14 }}>
        <div>
          <Insight>证据意识：前测 {v(o.test.pre)} → 后测 {v(o.test.post)}（配对 {o.test.paired} 人）</Insight>
          <Bars data={[{ label: "第 1 次课前测", value: o.test.pre || 0, color: "#94A3B8" }, { label: "第 22 次课后测", value: o.test.post || 0, color: `color-mix(in srgb, #5B4BDB, #fff var(--lift, 0%))` }, { label: "课堂小测·前", value: o.test.quizPre || 0, color: "#4338CA" }, { label: "课堂小测·后", value: o.test.quizPost || 0, color: `color-mix(in srgb, #4338CA, #fff var(--lift, 0%))` }]} height={150} />
        </div>
        <div>
          <Insight color={C.accent}>生命线：完成 k 个阶段的学生人数</Insight>
          <Bars data={o.lifecycle.reachedDist.map((n, k) => ({ label: String(k), value: n, color: k ? STAGES[k - 1].color : "#94A3B8" }))} height={150} />
        </div>
      </div>
    </div>
  );
}

/** “人工智能+”教学模式卡：实施流程、工具链、量化评价指标（成果报告要求“可复制、可推广”，配套流程、工具链与量化指标） */
function ModelCard() {
  return (
    <div style={{ border: "2px solid #22D3EE55", borderRadius: 16, background: "var(--card)", padding: 16 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <b style={{ fontSize: 17 }}>“人工智能+”教学模式</b>
        <button style={exportBtn} onClick={() => downloadCsv("人工智能+教学模式说明", [["模式", MODEL.name], ["一句话", MODEL.oneLine], [], ["层次", "概念", "做法"], ...MODEL.layers, [], ["环节", "做法"], ...MODEL.flow, [], ["工具链"], ...MODEL.tools.map((t) => [t]), [], ["量化评价指标"], ...MODEL.kpis.map((k) => [k]), [], ["覆盖的赛道情境"], ...AI_SCENES.map((k) => [k])])}>导出模式说明</button>
      </div>
      <div style={{ fontSize: 16, fontWeight: 800, color: "color-mix(in srgb, #0891B2, #fff var(--lift, 0%))", marginBottom: 4 }}>{MODEL.name}</div>
      <div style={{ fontSize: 14.5, color: "var(--mut)", marginBottom: 8, lineHeight: 1.7 }}>{MODEL.oneLine}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))", gap: 8, marginBottom: 10 }}>
        {MODEL.layers.map(([a, b, c]) => <div key={a} style={{ borderRadius: 10, padding: 10, background: "var(--card2)", border: "1px solid var(--line)", fontSize: 14 }}><div style={{ color: "var(--mut)" }}>{a}</div><b style={{ fontSize: 15 }}>{b}</b><div style={{ lineHeight: 1.6 }}>{c}</div></div>)}
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "stretch" }}>
        {MODEL.flow.map(([k, t], i) => (
          <div key={k} style={{ display: "flex", alignItems: "center", gap: 6, flex: "1 1 180px" }}>
            <div style={{ flex: 1, alignSelf: "stretch", borderRadius: 10, padding: 10, background: "var(--card2)", border: "1px solid var(--line)" }}>
              <div style={{ fontWeight: 800, fontSize: 14.5 }}>{k}</div><div style={{ fontSize: 13.5, color: "var(--mut)", lineHeight: 1.6 }}>{t}</div>
            </div>
            {i < MODEL.flow.length - 1 && <span style={{ color: "#0891B2", fontWeight: 900 }}>➜</span>}
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 10, marginTop: 10, fontSize: 14.5, lineHeight: 1.8 }}>
        <div><b>工具链</b>{MODEL.tools.map((t) => <div key={t}>· {t}</div>)}</div>
        <div><b>量化评价指标</b>{MODEL.kpis.map((t) => <div key={t}>· {t}</div>)}</div>
      </div>
    </div>
  );
}

/** 学情起点：第 1 次课学情问卷各题均分与低分人数（基于数据的学情分析） */
function ProfilePanel({ o }: { o: Outcomes }) {
  return (
    <div style={{ border: "1px solid var(--line)", borderRadius: 16, background: "var(--card)", padding: 16 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <b style={{ fontSize: 16 }}>学情起点（第 1 次课学情问卷，{o.profile.n} 人作答）</b>
        <span style={{ fontSize: 13.5, color: "var(--mut)" }}>1–5 分，低分 = 选 1 或 2 的人数；用于差异化教学与个性化干预</span>
        <button style={exportBtn} onClick={() => downloadCsv("学情起点", [["维度", "题目", "均分", "低分人数"], ...o.profile.items.map((it) => [it.dim, it.q, it.avg, it.low]), [], ["作答人数", o.profile.n]])}>导出 CSV</button>
      </div>
      {!o.profile.n ? <div style={{ fontSize: 15, color: "var(--mut)" }}>暂无。学生在第 1 次课的“课前”环节填写。</div> : (
        <div style={{ display: "grid", gap: 6 }}>
          {o.profile.items.map((it) => (
            <div key={it.key} style={{ display: "grid", gridTemplateColumns: "minmax(90px,110px) 1fr 60px 70px", gap: 8, alignItems: "center", fontSize: 14.5 }}>
              <b>{it.dim}</b>
              <div style={{ position: "relative", height: 12, borderRadius: 6, background: "var(--track)" }} title={it.q}><div style={{ position: "absolute", inset: 0, width: `${((it.avg || 0) / 5) * 100}%`, borderRadius: 6, background: "#0891B2" }} /></div>
              <span>{v(it.avg)}</span><span style={{ color: it.low ? "color-mix(in srgb, #B45309, #fff var(--lift, 0%))" : "var(--mut)" }}>低分 {it.low}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
