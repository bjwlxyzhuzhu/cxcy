"use client";
// 学生项目工作台：一个项目一条产品线，8 步进度由本体里的真实记录自动判定；现有模块挂在对应步骤上。
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LearnChrome from "../learn/LearnChrome";
import { box, field, Btn, Tag, api } from "@/components/arena/ui";
import RadarChart from "../apply/RadarChart";
import FdePanel from "@/components/fde/FdePanel";
import TeamDrawer, { type TeamProject } from "@/components/team/TeamDrawer";
import { FDE_PROJECTS } from "@/lib/fde-projects";
import { STEP_GUIDE, STEP_STATUS_LABEL, STEP_GEN, STEP_ARTIFACT, getCurrentProject, setCurrentProject, type StepStatus } from "@/lib/ontology/pipeline";
type ProjectItem = TeamProject;
type StepState = { step: number; key: string; label: string; status: StepStatus; certified: number; draft: number };
type Artifact = { id: string; kind: string; title: string; status: string; created_at: string };
type Progress = { project: { id: string; name: string }; steps: StepState[]; current: number; done: number; blockers: { key: string; text: string; n: number }[]; artifacts: Artifact[]; abilities?: Ability[] };
type Ability = { key: string; label: string; count: number; score: number; basis: { label: string; n: number }[] };

/** 8 步分成 6 个阶段，每阶段一种颜色，循序渐进 */
const PHASES = [
  { name: "发现问题", color: `color-mix(in srgb, #0E7490, #fff var(--lift, 0%))`, steps: [1, 2] },
  { name: "定义方案", color: `color-mix(in srgb, #1D4ED8, #fff var(--lift, 0%))`, steps: [3] },
  { name: "做出 MVP", color: `color-mix(in srgb, #2F5FD0, #fff var(--lift, 0%))`, steps: [4] },
  { name: "真实验证", color: `color-mix(in srgb, #B45309, #fff var(--lift, 0%))`, steps: [5] },
  { name: "迭代决策", color: `color-mix(in srgb, #C2410C, #fff var(--lift, 0%))`, steps: [6] },
  { name: "展示沉淀", color: `color-mix(in srgb, #BE185D, #fff var(--lift, 0%))`, steps: [7, 8] },
];

const phaseOf = (no: number) => PHASES.find((p) => p.steps.includes(no)) || PHASES[0];
const ABILITY_COLOR = ["#0E7490", "#BE185D", "#2F5FD0", "#B45309", "#15803D"];

export default function StudioPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [pid, setPid] = useState("");
  const [pr, setPr] = useState<Progress | null>(null);
  const [sel, setSel] = useState(0);
  const [msg, setMsg] = useState("");
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [team, setTeam] = useState(false);
  const [wide, setWide] = useState(true);
  useEffect(() => { const f = () => setWide(window.innerWidth >= 1100); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  const [note, setNote] = useState<{ ok: boolean; text: string; warnings?: string[] } | null>(null);
  const loadProjects = useCallback(async () => {
    try {
      const r = await api<{ items: ProjectItem[] }>("/api/ontology/project");
      setAuthed(true);
      setProjects(r.items);
      const saved = getCurrentProject();
      const pick = r.items.find((p) => p.id === saved)?.id || r.items[0]?.id || "";
      setPid(pick);
      if (pick && pick !== saved) setCurrentProject(pick);
    } catch (e) {
      if (/未登录/.test((e as Error).message)) setAuthed(false); else setMsg((e as Error).message);
    }
  }, []);
  useEffect(() => { loadProjects(); }, [loadProjects]);
  const loadProgress = useCallback(async (keepSel = false) => {
    if (!pid) { setPr(null); return; }
    try { const r = await api<Progress>(`/api/ontology/progress?project_id=${pid}`); setPr(r); if (!keepSel) setSel(r.current); }
    catch (e) { setMsg((e as Error).message); }
  }, [pid]);
  useEffect(() => { loadProgress(); }, [loadProgress]);
  useEffect(() => { setNote(null); }, [sel]);
  const CREATED: Record<string, string> = { track_profile: "赛道画像", task_brief: "任务书", product_version: "版本", test_report: "测试报告", evidence: "证据", decision: "决策", links: "关系" };
  async function aiDraft(stepNo: number) {
    setBusy(true); setNote({ ok: true, text: "AI 正在依据已认证的内容起草，约需几十秒…" });
    try {
      const r = await api<{ created: Record<string, number>; warnings: string[]; remaining: number | null }>("/api/ontology/generate", { body: { project_id: pid, step: STEP_GEN[stepNo] } });
      setNote({ ok: true, text: `✓ AI 起草了：${Object.entries(r.created).map(([k, v]) => `${CREATED[k] || k} ${v}`).join("、")}。都是草稿，请到项目本体逐条核对并认证。${r.remaining != null ? `（剩余积分 ${r.remaining}）` : ""}`, warnings: r.warnings });
      await loadProgress(true);
    } catch (e) { setNote({ ok: false, text: "✗ " + (e as Error).message }); }
    finally { setBusy(false); }
  }
  async function artifactAct(body: Record<string, unknown>, okText: string) {
    setBusy(true); setNote(null);
    try { await api("/api/ontology/action", { body }); setNote({ ok: true, text: "✓ " + okText }); await loadProgress(true); }
    catch (e) { setNote({ ok: false, text: "✗ " + (e as Error).message }); }
    finally { setBusy(false); }
  }
  const idx = Math.min(STEP_GUIDE.length, Math.max(1, sel || 1)) - 1;
  const g = STEP_GUIDE[idx];
  const s = pr?.steps[idx];
  const mine = projects.find((p) => p.id === pid);
  const showTeam = team || !pid || !mine?.group_no; // 还没选组时一直展开“选择分组与身份”
  return (
    <LearnChrome emoji="🛰️" title="我的项目" subtitle="人判断，AI 执行 · 用真实用户证据把 V0.1 做到 V1.0" wide>
      {authed === false && <div style={box}>请先登录（右上角），再进入你的项目工作台。</div>}
      {authed && (
        <>
          {/* 第一行：当前项目 + 进度 + “团队与项目”抽屉开关；新建 / 加队友 / FDE 项目库都收进抽屉 */}
          <div className="glass st-bar">
            <select value={pid} onChange={(e) => { setPid(e.target.value); setCurrentProject(e.target.value); }} style={{ ...field, width: "auto", minWidth: 240, fontWeight: 700 }} aria-label="当前项目">
              {projects.length === 0 && <option value="">还没有项目</option>}
              {projects.map((p) => <option key={p.id} value={p.id}>{p.group_no ? `第 ${p.group_no} 组 · ` : ""}{p.name}（{p.role === "owner" ? "团队负责人" : "组员"} · {p.members} 人）</option>)}
            </select>
            {pr && <span className="st-mut">已完成 <b style={{ color: "var(--ink)" }}>{pr.done}</b> / 8 步</span>}
            <button type="button" className="st-ghost" style={{ marginLeft: "auto" }} onClick={() => setTeam(!team)} aria-expanded={showTeam}>{showTeam ? "收起" : mine?.role === "owner" ? "管理小组" : "我的小组"}</button>
          </div>
          {pid && <DemoLink pid={pid} />}
          {pid && <MentorNotes pid={pid} />}
          {showTeam && (
            <TeamDrawer project={mine} onChanged={async (id) => { await loadProjects(); if (id) { setCurrentProject(id); setPid(id); } }}>
              {!pid && <ClaimFde onClaimed={async (id) => { setCurrentProject(id); await loadProjects(); setPid(id); }} />}
            </TeamDrawer>
          )}
          {msg && <div style={{ fontSize: 14.5, color: `color-mix(in srgb, ${msg.startsWith("✓") ? "#15803D" : "#B91C1C"}, #fff var(--lift, 0%))`, margin: "0 0 10px" }}>{msg}</div>}
          {pr && (
            <>
              {/* 8 步产品线：点圆点切换下面的步骤卡；状态由已认证的本体对象自动判定 */}
              <section className="glass st-line">
                <div className="st-steps" style={{ ["--p" as string]: Math.max(0, (pr.current - 1) / 7) }}>
                  {STEP_GUIDE.map((step) => {
                    const st = pr.steps[step.step - 1], on = sel === step.step;
                    const cls = st.status === "done" ? "ok" : step.step === pr.current ? "cur" : "";
                    return (
                      <button key={step.step} type="button" onClick={() => setSel(step.step)} aria-pressed={on} title={step.goal} className={"st-st " + cls + (on ? " sel" : "")}>
                        <b>{String(step.step).padStart(2, "0")}</b>{step.label}
                        <small>{st.certified || st.draft ? `已认证 ${st.certified}${st.draft ? ` · 草稿 ${st.draft}` : ""}` : st.status === "done" ? "已完成" : step.step === pr.current ? "你在这里" : "\u00a0"}</small>
                      </button>
                    );
                  })}
                </div>
              </section>
              <div className="st-main" style={{ display: "grid", gridTemplateColumns: wide ? "minmax(0,1fr) 340px" : "minmax(0,1fr)", gap: 20, alignItems: "start" }}>
                {/* 选中的这一步：全页主角 */}
                <section className="glass st-focus">
                  <div className="st-k">{phaseOf(g.step).name}{s ? ` · ${STEP_STATUS_LABEL[s.status]}` : ""}</div>
                  <h2 className="st-h"><em>{String(g.step).padStart(2, "0")}</em>{g.label}</h2>
                  <p className="st-mut" style={{ fontSize: 16 }}>{g.goal}</p>
                  <ol className="st-flow">
                    <li><span>AI 起草</span>{g.ai}</li>
                    <li><span>你来认证</span>{g.you}</li>
                    <li><span>完成条件</span>{g.doneWhen}</li>
                  </ol>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                    {STEP_GEN[g.step] && <button type="button" className="st-pri" disabled={busy} onClick={() => aiDraft(g.step)}>{busy ? "处理中…" : "AI 起草本步"}</button>}
                    {g.step === 2 && <Link href="/apply/ontology" className="st-pri">上传资料 → AI 自动建本体</Link>}
                    {STEP_ARTIFACT[g.step] && <button type="button" className="st-pri" disabled={busy} onClick={() => artifactAct({ action: "artifact.generate", project_id: pid, kind: STEP_ARTIFACT[g.step] }, g.step === 7 ? "已生成路演页，请预览审阅" : "已生成项目档案")}>{g.step === 7 ? "生成路演页" : "生成项目档案"}</button>}
                    {g.tools.map((t) => <Link key={t.href + t.label} href={t.href} className="st-ghost">{t.label}</Link>)}
                  </div>
                  {STEP_GEN[g.step] && <div className="st-mut" style={{ fontSize: 13.5, marginTop: 10 }}>AI 只依据本项目已认证的内容起草，结果都是草稿。默认使用老师在后台统一配置的模型，不需要自己填密钥；按“文本生成”扣积分（自己绑定了密钥的不扣）。</div>}
                  {note && (
                    <div style={{ marginTop: 12, fontSize: 14.5, lineHeight: 1.7, color: note.ok ? `color-mix(in srgb, #15803D, #fff var(--lift, 0%))` : `color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))` }}>
                      {note.text}
                      {note.warnings?.map((w, i) => <div key={i} style={{ color: `color-mix(in srgb, #B45309, #fff var(--lift, 0%))` }}>⚠ {w}</div>)}
                      {note.ok && STEP_GEN[g.step] && <div><Link href="/apply/ontology?filter=draft" style={{ color: "var(--cyan)" }}>去项目本体认证 →</Link></div>}
                    </div>
                  )}
                  {STEP_ARTIFACT[g.step] && (
                    <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
                      {pr.artifacts.filter((a) => a.kind === STEP_ARTIFACT[g.step]).length === 0 && <div className="st-mut" style={{ fontSize: 14 }}>还没有生成。只收录已认证 / 教师已确认的内容，不调用模型、不扣积分。</div>}
                      {pr.artifacts.filter((a) => a.kind === STEP_ARTIFACT[g.step]).map((a) => (
                        <div key={a.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 14.5, borderTop: "1px solid var(--line)", paddingTop: 6 }}>
                          <Tag color={a.status === "certified" ? "#15803D" : "#B45309"}>{a.status === "certified" ? (a.kind === "pitch" ? "已审阅确认" : "已归档") : "待审阅"}</Tag>
                          <span className="st-mut">{new Date(a.created_at).toLocaleString("zh-CN", { hour12: false })}</span>
                          <a href={`/api/ontology/artifact?id=${a.id}`} target="_blank" rel="noreferrer" style={{ color: "var(--cyan)" }}>预览</a>
                          <a href={`/api/ontology/artifact?id=${a.id}&download=1`} style={{ color: "var(--cyan)" }}>下载 HTML</a>
                          {a.status === "draft" && <Btn small color="#15803D" disabled={busy} onClick={() => artifactAct({ action: "artifact.certify", id: a.id }, "已审阅确认")}>审阅确认</Btn>}
                          <Btn small ghost color="#B91C1C" disabled={busy} onClick={() => artifactAct({ action: "artifact.revoke", id: a.id }, "已撤回")}>撤回</Btn>
                        </div>
                      ))}
                    </div>
                  )}
                  <details className="st-more">
                    <summary>更多工具：项目本体、术语口径、知识星球</summary>
                    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8, fontSize: 14 }}>
                      {[["项目本体", "/apply/ontology"], ["术语口径", "/apply/ontology?tab=glossary"], ["操作记录", "/apply/ontology?tab=audit"], ["理论", "/learn/theory"], ["案例", "/learn/cases"], ["模板", "/learn/templates"], ["政策", "/learn/policy"]].map(([l, h]) => (
                        <Link key={h} href={h} style={{ color: "var(--cyan)" }}>{l}</Link>
                      ))}
                    </div>
                  </details>
                </section>
                {/* 右侧：只在有卡点时提醒；五力雷达默认收起 */}
                <div style={{ display: "grid", gap: 16 }}>
                  <section className="glass st-side" style={{ borderColor: pr.blockers.length ? "rgba(251,191,36,.5)" : undefined }}>
                    <h3>卡点提醒</h3>
                    {pr.blockers.length === 0 ? <div className="st-mut" style={{ fontSize: 14.5 }}>暂无卡点，按产品线往下走即可。</div> :
                      pr.blockers.map((b) => <div key={b.key} style={{ fontSize: 14.5, color: "var(--warn)", lineHeight: 1.8 }}>⚠ {b.n} {b.text}</div>)}
                  </section>
                  {pr.abilities && (
                    <details className="glass st-side">
                      <summary><h3 style={{ display: "inline" }}>学情画像 · 五力雷达</h3></summary>
                      <div className="st-mut" style={{ fontSize: 13.5, margin: "6px 0" }}>只统计已认证的记录，不由 AI 打分</div>
                      <RadarChart size={260} accent="#38D6FF" axes={pr.abilities.map((a) => ({ label: a.label, score: a.score, max: 100 }))} valueText={(i) => `${pr.abilities![i].count} 条`} />
                      <div style={{ display: "grid", gap: 4 }}>
                        {pr.abilities.map((a, i) => (
                          <div key={a.key} style={{ fontSize: 14, display: "flex", gap: 6, alignItems: "center" }} title={a.basis.map((b) => `${b.label} ${b.n}`).join(" · ")}>
                            <span style={{ width: 8, height: 8, borderRadius: 4, background: ABILITY_COLOR[i] }} />{a.label}<b style={{ marginLeft: "auto" }}>{a.count}</b>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            </>
          )}
          {/* 任务书 / 本体图 / 本体验证 / 作品体检 / 多元评价 */}
          {pid && <div style={{ marginTop: 20 }}><FdePanel key={pid} projectId={pid} /></div>}
          <style dangerouslySetInnerHTML={{ __html: `
            .st-bar{display:flex;align-items:center;gap:16px;flex-wrap:wrap;border-radius:20px;padding:12px 16px;margin-bottom:16px}
            .st-mut{color:var(--mut)}
            .st-drawer{border-radius:20px;padding:18px 20px;margin-bottom:16px}
            .st-ghost{display:inline-flex;align-items:center;height:44px;padding:0 18px;border-radius:12px;background:var(--glass2);border:1px solid var(--line);color:var(--ink);font:inherit;font-size:15px;font-weight:600;text-decoration:none;cursor:pointer}
            .st-ghost:hover{border-color:var(--cyan)}
            .st-pri{display:inline-flex;align-items:center;height:48px;padding:0 22px;border-radius:14px;background:var(--pill);color:#fff;border:0;font:inherit;font-size:15.5px;font-weight:700;text-decoration:none;cursor:pointer;box-shadow:0 10px 28px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.35)}
            .st-pri:disabled{opacity:.5;cursor:not-allowed}
            .st-line{border-radius:24px;padding:24px 28px 20px;margin-bottom:20px}
            .st-steps{position:relative;display:grid;grid-template-columns:repeat(8,1fr)}
            .st-steps::before,.st-steps::after{content:"";position:absolute;left:6.25%;top:24px;height:4px;border-radius:4px}
            .st-steps::before{right:6.25%;background:var(--line)}
            .st-steps::after{width:calc(87.5% * var(--p,0));background:linear-gradient(90deg,#4F6BED,#38D6FF)}
            .st-st{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0 4px 6px;background:none;border:0;border-radius:14px;font:inherit;font-size:15px;color:var(--mut);cursor:pointer;text-align:center}
            .st-st b{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;font-family:Consolas,monospace;font-size:16px;background:#fff;border:2px solid var(--line);transition:transform .25s}
            .st-st:hover b{transform:scale(1.08)}
            .st-st.ok{color:var(--ink)}.st-st.ok b{background:#4F6BED;border-color:#4F6BED;color:#fff}
            .st-st.cur{color:var(--ink);font-weight:700}
            .st-st.cur b{border:3px solid #38D6FF;color:#0891B2;box-shadow:0 0 0 8px rgba(56,214,255,.18),0 0 30px rgba(56,214,255,.55)}
            .st-st.sel{background:var(--glass2);outline:1px solid var(--line)}
            .st-st small{font-size:12.5px;color:var(--mut);font-weight:400}
            .st-focus{border-radius:24px;padding:32px 36px}
            .st-k{font-size:14px;color:var(--cyan);letter-spacing:.1em;font-weight:700}
            .st-h{font-size:38px;margin:10px 0 6px;line-height:1.2;color:var(--ink)}
            .st-h em{font-style:normal;font-family:Consolas,monospace;margin-right:12px;background:linear-gradient(90deg,#4F6BED,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent}
            .st-flow{list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:20px 0 22px;counter-reset:f}
            .st-flow li{counter-increment:f;padding:14px 16px;border-radius:16px;background:var(--card2);border:1px solid var(--line);font-size:14.5px;line-height:1.65}
            .st-flow li span{display:block;font-weight:800;color:var(--ink);margin-bottom:4px}
            .st-flow li span::before{content:counter(f) " · ";font-family:Consolas,monospace;color:var(--cyan)}
            .st-more{margin-top:20px;padding-top:12px;border-top:1px solid var(--line)}
            .st-more summary{cursor:pointer;color:var(--mut);font-size:14px}
            .st-side{border-radius:20px;padding:20px 22px}
            .st-side h3{font-size:16px;font-weight:800;margin-bottom:8px;color:var(--ink)}
            details.st-side summary{cursor:pointer;list-style:none}
            details.st-side summary::after{content:" ▾";color:var(--mut)}
            details.st-side[open] summary::after{content:" ▴"}
            @media (max-width:900px){.st-flow{grid-template-columns:1fr}.st-steps{grid-template-columns:repeat(4,1fr);row-gap:16px}.st-steps::before,.st-steps::after{display:none}}
          ` }} />
        </>
      )}
    </LearnChrome>
  );
}

/** 领取 FDE 真实项目（第 5 次课）：队长点一下即新建团队项目并预填任务书，再添加队友 */
function ClaimFde({ onClaimed }: { onClaimed: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const claim = async (key: string) => {
    setMsg("");
    try { const r = await api<{ id: string; existed?: boolean }>("/api/fde", { body: { action: "claim", key } }); setMsg(r.existed ? "你已经领取过这个项目" : "✓ 已领取，请在上方添加队友，并在任务书里和需求方商定验收标准"); onClaimed(r.id); setOpen(false); }
    catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div style={{ ...box, marginBottom: 14 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <b style={{ fontSize: 16 }}>FDE 真实项目库</b><span style={{ fontSize: 14.5, color: "var(--mut)" }}>8 个项目对应全班 8 个小组，第 5 次课由队长领取立项</span>
        <span style={{ marginLeft: "auto" }}><Btn small ghost onClick={() => setOpen(!open)}>{open ? "收起" : "查看并领取"}</Btn></span>
      </div>
      {msg && <div style={{ marginTop: 6, fontSize: 14.5, color: msg.startsWith("✓") ? "#15803D" : "#B45309" }}>{msg}</div>}
      {open && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,260px),1fr))", gap: 10, marginTop: 10 }}>
          {FDE_PROJECTS.map((p) => (
            <div key={p.key} style={{ padding: 12, borderRadius: 10, background: "var(--card2)", border: "1px solid var(--line)" }}>
              <b style={{ fontSize: 16 }}>{p.icon} {p.name}</b>
              <div style={{ fontSize: 14.5, lineHeight: 1.7, marginTop: 4 }}><div>需求方：{p.client}</div><div>场景：{p.scene}</div><div style={{ color: "var(--mut)" }}>{p.need}</div><div style={{ color: "var(--mut)" }}>区域：{p.region} · 思政：{p.ideology}</div></div>
              <div style={{ marginTop: 8 }}><Btn small onClick={() => claim(p.key)}>领取这个项目</Btn></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 作品演示链接：路演、同伴试用、导师验收都点这里。组长填写，组员可见；可运行地址优先，打不开时填 1 分钟演示视频链接 */
function DemoLink({ pid }: { pid: string }) {
  type W = { title: string; version: string; url: string; created_at: string };
  const [w, setW] = useState<W | null>(null);
  const [can, setCan] = useState(false);
  const [url, setUrl] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const r = await api<{ work: W | null; canEdit: boolean }>(`/api/projects/demo?project_id=${encodeURIComponent(pid)}`); setW(r.work); setCan(r.canEdit); setUrl(r.work?.url || ""); }
    catch { setW(null); }
  }, [pid]);
  useEffect(() => { setMsg(null); load(); }, [load]);
  const save = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ unchanged?: boolean; work: W }>("/api/projects/demo", { body: { project_id: pid, url: url.trim() } });
      setMsg({ ok: true, text: r.unchanged ? "✓ 链接没有变化" : `✓ 已提交（${r.work.version}），作品展台、同伴提问、导师页都能点开` });
      await load();
    } catch (e) { setMsg({ ok: false, text: "✗ " + (e as Error).message }); } finally { setBusy(false); }
  };
  const has = !!w?.url;
  return (
    <section className="glass" style={{ padding: "12px 16px", margin: "0 0 12px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", borderLeft: `4px solid ${has ? "#15803D" : "#B45309"}` }}>
      <b style={{ fontSize: 16 }}>🔗 作品演示链接</b>
      {can ? (
        <>
          <input style={{ ...field, flex: "1 1 320px", width: "auto" }} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…  可运行的作品地址；暂时打不开就填 1 分钟演示视频链接" aria-label="作品演示链接" />
          <Btn small onClick={save} disabled={busy || !url.trim()}>{busy ? "提交中…" : has ? "更新链接" : "提交链接"}</Btn>
        </>
      ) : has ? <a href={w!.url} target="_blank" rel="noreferrer" style={{ color: "var(--cyan)", wordBreak: "break-all" }}>{w!.url}</a> : <span style={{ color: "var(--mut)" }}>组长还没有提交</span>}
      <span style={{ fontSize: 14, color: has ? "var(--mut)" : "#B45309", flexBasis: "100%" }}>
        {msg ? <b style={{ color: msg.ok ? "#15803D" : "#B91C1C" }}>{msg.text}</b>
          : has ? `当前 ${w!.version}。路演、同伴“亲手试用”、导师验收都点这个链接；改了地址会记为新版本，旧版本保留。`
          : "⚠ 还没提交：第 20 次课路演前必须填写。可运行地址优先；作品暂时打不开，就先填一个 1 分钟演示视频的链接。"}
      </span>
    </section>
  );
}

/** 产业导师现场点评：导师到课堂口头点评，组长当场记下（导师无需登录）；组员可见，进入多元评价 */
function MentorNotes({ pid }: { pid: string }) {
  type N = { id: string; alias: string; strengths: string; issues: string; suggestion: string; acceptance: string; created_at: string };
  const empty = { mentor: "A", strengths: "", issues: "", suggestion: "", acceptance: "none" };
  const [items, setItems] = useState<N[]>([]);
  const [can, setCan] = useState(false);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(empty);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { const r = await api<{ items: N[]; canEdit: boolean }>(`/api/projects/mentor-note?project_id=${encodeURIComponent(pid)}`); setItems(r.items); setCan(r.canEdit); } catch { setItems([]); }
  }, [pid]);
  useEffect(() => { setMsg(null); setOpen(false); load(); }, [load]);
  const save = async () => {
    setBusy(true); setMsg(null);
    try { await api("/api/projects/mentor-note", { body: { project_id: pid, ...f } }); setF(empty); setOpen(false); setMsg({ ok: true, text: "✓ 已记录导师建议" }); await load(); }
    catch (e) { setMsg({ ok: false, text: "✗ " + (e as Error).message }); } finally { setBusy(false); }
  };
  const ACC: Record<string, string> = { none: "暂不验收", pass: "验收通过", revise: "需修改后再验收" };
  const ta = { ...field, minHeight: 56, resize: "vertical" as const };
  return (
    <section className="glass" style={{ padding: "12px 16px", margin: "0 0 12px" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <b style={{ fontSize: 16 }}>🧑‍🏫 产业导师现场建议（{items.length}）</b>
        <span style={{ fontSize: 14, color: "var(--mut)" }}>导师在课堂上口头点评，{can ? "由你当场记下" : "由组长记录"}；导师无需登录。</span>
        {can && <span style={{ marginLeft: "auto" }}><Btn small onClick={() => { setOpen(!open); setMsg(null); }}>{open ? "收起" : "＋ 记录导师建议"}</Btn></span>}
      </div>
      {msg && <div style={{ fontSize: 14.5, fontWeight: 700, marginTop: 6, color: msg.ok ? "#15803D" : "#B91C1C" }}>{msg.text}</div>}
      {open && can && (
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 15 }}>
            <span>哪位导师：</span>{["A", "B"].map((k) => <label key={k}><input type="radio" checked={f.mentor === k} onChange={() => setF({ ...f, mentor: k })} /> 产业导师 {k}</label>)}
          </div>
          <textarea style={ta} value={f.strengths} onChange={(e) => setF({ ...f, strengths: e.target.value })} placeholder="亮点：导师肯定了什么" aria-label="亮点" />
          <textarea style={ta} value={f.issues} onChange={(e) => setF({ ...f, issues: e.target.value })} placeholder="关键问题：导师指出的最大问题（尽量记原话）" aria-label="关键问题" />
          <textarea style={ta} value={f.suggestion} onChange={(e) => setF({ ...f, suggestion: e.target.value })} placeholder="改进建议：导师建议下一步怎么做" aria-label="改进建议" />
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", fontSize: 15 }}>
            <span>导师对任务书的验收意见：</span>{Object.entries(ACC).map(([k, l]) => <label key={k}><input type="radio" checked={f.acceptance === k} onChange={() => setF({ ...f, acceptance: k })} /> {l}</label>)}
            <span style={{ marginLeft: "auto" }}><Btn small onClick={save} disabled={busy}>{busy ? "保存中…" : "保存"}</Btn></span>
          </div>
          <div style={{ fontSize: 13.5, color: "var(--mut)" }}>如实记录导师说的话，不要替导师加工或美化；教师可在作品展台看到并核对。</div>
        </div>
      )}
      {items.map((n) => (
        <div key={n.id} style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid var(--line)", fontSize: 14.5, lineHeight: 1.7 }}>
          <b>{n.alias}</b><span style={{ color: "var(--mut)", marginLeft: 8 }}>{ACC[n.acceptance] || ""} · {n.created_at.slice(0, 10)}</span>
          {n.strengths && <div>👍 {n.strengths}</div>}{n.issues && <div>❗ {n.issues}</div>}{n.suggestion && <div>➡ {n.suggestion}</div>}
        </div>
      ))}
    </section>
  );
}

