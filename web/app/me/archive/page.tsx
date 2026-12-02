"use client";
// 我的成长档案：一条生命线（定方向 → 参赛获奖，9 个阶段）+ 智能体作品库（版本链）+ 参赛获奖 + 阶段记录 + 证据意识前后测。
// 档案挂在学生账号上，跨学期、跨课程一直保留；作品部署、应用记录、获奖需教师确认后才计入。
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import LearnChrome from "../../learn/LearnChrome";
import { Section, Stat, StatRow, Insight, Empty, C, lift } from "@/components/ui/kit";
import { Btn, Tag, api, field, lab } from "@/components/arena/ui";
import { ReviewTag, compressImage } from "@/components/archive/shared";
import { STAGES, WORK_STAGE_LABEL, AWARD_LEVEL_LABEL, stageOf } from "@/lib/curriculum";

type StageState = { no: number; key: string; label: string; status: "done" | "doing" | "todo"; at: string | null; basis: string };
type Work = { id: string; title: string; version: string; url: string; stage: string; note: string; screenshot: string; status: string; review_note: string; created_at: string };
type Award = { id: string; kind: string; contest: string; level: string; rank: string; award_date: string; proof: string; note: string; status: string; review_note: string; created_at: string };
type Ms = { id: string; stage: string; title: string; note: string; proof_url: string; metrics: { real_users?: number }; status: string; review_note: string; created_at: string };
type Data = { project: { id: string; name: string } | null; stages: StageState[]; works: Work[]; awards: Award[]; milestones: Ms[]; tests: { pre: { score: number } | null; post: { score: number } | null } };

const d10 = (s: string | null) => (s ? new Date(s).toLocaleDateString("zh-CN") : "");

export default function ArchivePage() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(async () => {
    try { setData(await api<Data>("/api/me/archive")); setErr(""); } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => {
    const m = new Map<string, Work[]>();
    for (const w of data?.works || []) m.set(w.title, [...(m.get(w.title) || []), w]);
    return [...m.entries()].map(([title, vs]) => ({ title, versions: vs.slice().sort((a, b) => (a.created_at < b.created_at ? -1 : 1)) }));
  }, [data]);

  if (err) return <LearnChrome title="我的成长档案"><Section>{/未登录/.test(err) ? "请先登录。" : err}</Section></LearnChrome>;
  if (!data) return <LearnChrome title="我的成长档案"><Section>加载中…</Section></LearnChrome>;

  const reached = data.stages.filter((s) => s.status === "done").length;
  const current = data.stages.find((s) => s.status !== "done");
  const deployed = new Set(data.works.filter((w) => w.status === "confirmed" && (w.stage === "deployed" || w.stage === "in_use")).map((w) => w.title)).size;
  const honors = data.awards.filter((a) => a.status === "confirmed");

  return (
    <LearnChrome title="我的成长档案" subtitle="从定方向到参赛获奖，每一步都留在这里；跨学期一直保留">
      <div style={{ display: "grid", gap: 16 }}>
        <StatRow>
          <Stat label="生命线已完成" value={reached} unit="/ 9 阶段" note={current ? `待完成：${current.label}` : "全部阶段已完成"} />
          <Stat label="智能体作品" value={groups.length} unit="个" note={`共 ${data.works.filter((w) => w.status !== "rejected").length} 个版本`} color={C.accent} />
          <Stat label="教师确认已部署" value={deployed} unit="个" color="#A21CAF" />
          <Stat label="荣誉（已审核）" value={honors.length} unit="项" note={honors.filter((a) => a.kind === "award").length ? `获奖 ${honors.filter((a) => a.kind === "award").length} 项` : "参赛与获奖都会记录"} color={C.ok} />
          <Stat label="证据意识" value={data.tests.pre ? data.tests.pre.score : "—"} unit={data.tests.post ? `→ ${data.tests.post.score}` : "分"} note={data.tests.pre ? (data.tests.post ? "前测 → 后测" : "前测（第 22 次课做后测）") : "第 1 次课做前测"} color={C.orange} />
        </StatRow>

        <Tips />

        <Section title="我的生命线" extra={data.project ? <Tag>项目：{data.project.name}</Tag> : <Link href="/studio" style={{ color: lift(C.accent), fontSize: 15 }}>还没有项目，去项目工作台新建 →</Link>}>
          <Insight>{reached ? `已完成 ${reached} 个阶段${current ? `，还没完成的最早一步是「${current.label}」：${stageOf(current.key)?.goal}` : "，继续用作品参赛、落地"}。` : "从第 1 次课的“定方向”开始，每完成一个阶段这里就会亮起来。"}</Insight>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 10 }}>
            {data.stages.map((s) => {
              const g = stageOf(s.key)!;
              const done = s.status === "done", doing = s.status === "doing";
              return (
                <div key={s.key} style={{ borderRadius: 14, padding: 12, border: `2px solid ${done ? g.color : doing ? g.color + "88" : "var(--line)"}`, background: done ? `${g.color}12` : "var(--card2)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 20 }}>{g.icon}</span>
                    <b style={{ fontSize: 16, color: done || doing ? g.color : "#475569" }}>{s.no}. {s.label}</b>
                  </div>
                  <div style={{ fontSize: 14, marginTop: 6, color: done ? g.color : doing ? "#1F2937" : "#64748B", fontWeight: 700 }}>{done ? `✓ ${d10(s.at)}` : doing ? "进行中" : "未开始"}</div>
                  <div style={{ fontSize: 13.5, color: "var(--mut)", marginTop: 4, lineHeight: 1.5 }}>{g.doneWhen}</div>
                </div>
              );
            })}
          </div>
        </Section>

        <WorksSection groups={groups} onSaved={load} />
        <AwardsSection awards={data.awards} onSaved={load} />
        <MilestoneSection items={data.milestones} onSaved={load} />
      </div>
    </LearnChrome>
  );
}

function WorksSection({ groups, onSaved }: { groups: { title: string; versions: Work[] }[]; onSaved: () => void }) {
  const [f, setF] = useState({ title: "", version: "V0.1", url: "", stage: "develop", note: "", screenshot: "" });
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const newVersion = (g: { title: string; versions: Work[] }) => {
    const last = g.versions[g.versions.length - 1];
    const m = /^V(\d+)\.(\d+)$/i.exec(last?.version || "");
    setF({ title: g.title, version: m ? `V${m[1]}.${Number(m[2]) + 1}` : "", url: last?.url || "", stage: last?.stage || "develop", note: "", screenshot: "" });
    setOpen(true); setMsg("");
  };
  const save = async () => {
    setBusy(true); setMsg("");
    try { await api("/api/me/archive", { body: { action: "work", ...f } }); setOpen(false); setF({ title: "", version: "V0.1", url: "", stage: "develop", note: "", screenshot: "" }); onSaved(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Section title={<span id="works">智能体作品库</span>} extra={<Btn small onClick={() => { setOpen(!open); setMsg(""); }}>{open ? "收起" : "＋ 提交作品 / 新版本"}</Btn>}>
      <Insight color={C.accent}>每次更新都提交一个新版本，旧版本保留不能改，形成迭代链。作品放在哪里由你决定，这里只记链接；老师打开链接确认后才算“已部署”。</Insight>
      {open && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12, padding: 14, borderRadius: 12, background: "var(--card2)", border: "1px solid var(--line)", marginBottom: 14 }}>
          <label><span style={lab}>作品名称</span><input style={field} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="如：钛材质检小助手" /></label>
          <label><span style={lab}>版本号</span><input style={field} value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} placeholder="V0.1" /></label>
          <label><span style={lab}>所处阶段</span>
            <select style={field} value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>
              {Object.entries(WORK_STAGE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>作品链接（已部署 / 应用中必填）</span><input style={field} value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…" /></label>
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>这个版本改了什么、依据是什么</span><textarea style={{ ...field, minHeight: 70 }} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="如：根据 5 位质检员的试用反馈，增加了缺陷图片识别……" /></label>
          <label><span style={lab}>截图（可选）</span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { setF({ ...f, screenshot: await compressImage(file) }); } catch (x) { setMsg((x as Error).message); } }} />
          </label>
          {f.screenshot && <img src={f.screenshot} alt="截图预览" style={{ maxHeight: 90, borderRadius: 8, border: "1px solid var(--line)" }} />}
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "center" }}>
            <Btn onClick={save} disabled={busy}>{busy ? "提交中…" : "提交"}</Btn>
            {msg && <span style={{ color: lift("#B91C1C"), fontSize: 15 }}>{msg}</span>}
          </div>
        </div>
      )}
      {!groups.length && <Empty>还没有作品。第 13 次课（智能体开发 Ⅰ）做出 V0.1 后，在这里提交链接。</Empty>}
      <div style={{ display: "grid", gap: 12 }}>
        {groups.map((g) => (
          <div key={g.title} style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
              <b style={{ fontSize: 17 }}>🤖 {g.title}</b>
              <Tag color={C.accent}>{g.versions.length} 个版本</Tag>
              <span style={{ marginLeft: "auto" }}><Btn small ghost onClick={() => newVersion(g)}>提交新版本</Btn></span>
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "stretch", overflowX: "auto", paddingBottom: 4 }}>
              {g.versions.map((v, i) => (
                <div key={v.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ minWidth: 220, maxWidth: 280, borderRadius: 10, padding: 10, background: v.status === "rejected" ? "color-mix(in srgb, #B91C1C 16%, transparent)" : "var(--card2)", border: "1px solid var(--line)" }}>
                    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                      <b style={{ fontSize: 16, color: lift(C.primary) }}>{v.version}</b>
                      <Tag color="#6D28D9">{WORK_STAGE_LABEL[v.stage] || v.stage}</Tag>
                    </div>
                    <div style={{ fontSize: 13.5, color: "var(--mut)", margin: "4px 0" }}>{d10(v.created_at)}</div>
                    {v.url && <a href={v.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, color: lift(C.accent), wordBreak: "break-all" }}>打开作品 ↗</a>}
                    {v.note && <div style={{ fontSize: 14, lineHeight: 1.6, marginTop: 4 }}>{v.note}</div>}
                    {v.screenshot && <img src={v.screenshot} alt={`${g.title} ${v.version} 截图`} style={{ width: "100%", borderRadius: 6, marginTop: 6, border: "1px solid var(--line)" }} />}
                    <div style={{ marginTop: 6 }}><ReviewTag status={v.status} note={v.review_note} /></div>
                  </div>
                  {i < g.versions.length - 1 && <span style={{ color: lift(C.accent), fontWeight: 900, fontSize: 18 }}>➜</span>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

function AwardsSection({ awards, onSaved }: { awards: Award[]; onSaved: () => void }) {
  const blank = { kind: "award", contest: "", level: "school", rank: "", award_date: "", proof: "", note: "" };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setMsg("");
    try { await api("/api/me/archive", { body: { action: "award", ...f } }); setOpen(false); setF(blank); onSaved(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Section title="参赛与获奖" extra={<Btn small color={C.ok} onClick={() => { setOpen(!open); setMsg(""); }}>{open ? "收起" : "＋ 登记参赛 / 获奖"}</Btn>}>
      <Insight color={C.ok}>课程结束后也可以继续登记。教师审核通过后进入“荣誉馆”。获奖只进档案，不计入课程成绩。</Insight>
      {open && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, padding: 14, borderRadius: 12, background: "var(--card2)", border: "1px solid var(--line)", marginBottom: 14 }}>
          <label><span style={lab}>类型</span>
            <select style={field} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="award">获奖</option><option value="entry">参赛（已报名 / 入围）</option></select>
          </label>
          <label style={{ gridColumn: "span 2" }}><span style={lab}>赛事名称</span><input style={field} value={f.contest} onChange={(e) => setF({ ...f, contest: e.target.value })} placeholder="如：中国国际大学生创新大赛（校赛）" /></label>
          <label><span style={lab}>级别</span>
            <select style={field} value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })}>{Object.entries(AWARD_LEVEL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label><span style={lab}>{f.kind === "award" ? "获奖等次" : "进展（可选）"}</span><input style={field} value={f.rank} onChange={(e) => setF({ ...f, rank: e.target.value })} placeholder={f.kind === "award" ? "如：一等奖 / 银奖" : "如：已入围复赛"} /></label>
          <label><span style={lab}>日期</span><input type="date" style={field} value={f.award_date} onChange={(e) => setF({ ...f, award_date: e.target.value })} /></label>
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>佐证：公示链接，或上传证书图片{f.kind === "award" ? "（获奖必填）" : ""}</span>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <input style={{ ...field, flex: "1 1 260px" }} value={f.proof.startsWith("data:") ? "（已选择证书图片）" : f.proof} onChange={(e) => setF({ ...f, proof: e.target.value })} placeholder="https://…" />
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { setF({ ...f, proof: await compressImage(file) }); } catch (x) { setMsg((x as Error).message); } }} />
            </div>
          </label>
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>备注（参赛作品、团队分工等）</span><input style={field} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "center" }}>
            <Btn color={C.ok} onClick={save} disabled={busy}>{busy ? "提交中…" : "提交审核"}</Btn>
            {msg && <span style={{ color: lift("#B91C1C"), fontSize: 15 }}>{msg}</span>}
          </div>
        </div>
      )}
      {!awards.length && <Empty>还没有参赛或获奖记录。</Empty>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 10 }}>
        {awards.map((a) => (
          <div key={a.id} style={{ borderRadius: 12, padding: 12, border: `1px solid ${a.status === "confirmed" ? "#15803D55" : "var(--line)"}`, background: a.status === "confirmed" ? "color-mix(in srgb, #15803D 16%, transparent)" : "var(--card2)" }}>
            <div style={{ fontSize: 15.5, fontWeight: 800 }}>{a.kind === "award" ? "🏆" : "🎫"} {a.contest}</div>
            <div style={{ fontSize: 14.5, margin: "4px 0", color: "var(--mut)" }}>{AWARD_LEVEL_LABEL[a.level]} · {a.rank || (a.kind === "entry" ? "参赛" : "")} {a.award_date && `· ${a.award_date}`}</div>
            {a.proof.startsWith("data:image") && <img src={a.proof} alt="证书" style={{ width: "100%", maxHeight: 140, objectFit: "contain", borderRadius: 6, border: "1px solid var(--line)" }} />}
            {a.proof.startsWith("http") && <a href={a.proof} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, color: lift(C.accent) }}>查看公示 ↗</a>}
            <div style={{ marginTop: 6 }}><ReviewTag status={a.status} note={a.review_note} /></div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/** 阶段记录：平台无法自动判定的部分（方向卡、应用记录、评审迭代等），由学生说明、教师确认 */
function MilestoneSection({ items, onSaved }: { items: Ms[]; onSaved: () => void }) {
  const choices = STAGES.filter((s) => s.key !== "deploy" && s.key !== "compete");
  const [f, setF] = useState({ stage: "apply", title: "", note: "", proof_url: "", real_users: "" });
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setMsg("");
    try { await api("/api/me/archive", { body: { action: "milestone", ...f } }); setOpen(false); setF({ stage: "apply", title: "", note: "", proof_url: "", real_users: "" }); onSaved(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Section title="阶段记录（应用、落地等）" extra={<Btn small ghost onClick={() => { setOpen(!open); setMsg(""); }}>{open ? "收起" : "＋ 写一条阶段记录"}</Btn>}>
      <Insight color={C.warn}>平台记不到的真实进展（如在企业、景区的试用，真实用户数，合作意向）写在这里，教师确认后点亮对应阶段。</Insight>
      {open && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 12, padding: 14, borderRadius: 12, background: "var(--card2)", border: "1px solid var(--line)", marginBottom: 14 }}>
          <label><span style={lab}>阶段</span>
            <select style={field} value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value })}>{choices.map((s) => <option key={s.key} value={s.key}>{s.no}. {s.label}</option>)}</select>
          </label>
          <label style={{ gridColumn: "span 2" }}><span style={lab}>标题</span><input style={field} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="如：在某钛材加工厂试用两周" /></label>
          {f.stage === "apply" && <label><span style={lab}>真实用户数</span><input style={field} inputMode="numeric" value={f.real_users} onChange={(e) => setF({ ...f, real_users: e.target.value.replace(/\D/g, "") })} /></label>}
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>说明（做了什么、结果如何）</span><textarea style={{ ...field, minHeight: 70 }} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          <label style={{ gridColumn: "1 / -1" }}><span style={lab}>佐证链接（可选）</span><input style={field} value={f.proof_url} onChange={(e) => setF({ ...f, proof_url: e.target.value })} placeholder="https://…" /></label>
          <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10, alignItems: "center" }}>
            <Btn onClick={save} disabled={busy}>{busy ? "提交中…" : "提交教师确认"}</Btn>
            {msg && <span style={{ color: lift("#B91C1C"), fontSize: 15 }}>{msg}</span>}
          </div>
        </div>
      )}
      {!items.length && <Empty>还没有阶段记录。</Empty>}
      <div style={{ display: "grid", gap: 8 }}>
        {items.map((m) => (
          <div key={m.id} style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap", padding: "10px 12px", borderRadius: 10, border: "1px solid var(--line)" }}>
            <Tag color={stageOf(m.stage)?.color}>{stageOf(m.stage)?.label}</Tag>
            <div style={{ flex: "1 1 260px" }}>
              <b style={{ fontSize: 15.5 }}>{m.title}</b>{m.metrics?.real_users ? <span style={{ fontSize: 14, color: "var(--mut)" }}> · 真实用户 {m.metrics.real_users} 人</span> : null}
              <div style={{ fontSize: 14.5, color: "var(--mut)", lineHeight: 1.6 }}>{m.note}</div>
              {m.proof_url && <a href={m.proof_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14, color: lift(C.accent) }}>佐证 ↗</a>}
            </div>
            <ReviewTag status={m.status} note={m.review_note} />
          </div>
        ))}
      </div>
    </Section>
  );
}

/** 个性化学习建议：按本人记录按规则生成，不调用模型、不打分 */
function Tips() {
  const [items, setItems] = useState<{ level: string; title: string; text: string; href?: string }[]>([]);
  useEffect(() => { api<{ items: typeof items }>("/api/me/feedback").then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  if (!items.length) return null;
  const col = (l: string) => (l === "praise" ? "#4ADE80" : l === "focus" ? "#22D3EE" : "#FACC15");
  return (
    <Section title="给你的学习建议" extra={<span style={{ fontSize: 13.5, color: "var(--mut)" }}>按你的作答、作品与闯关记录生成，不打分</span>}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 8 }}>
        {items.map((t, i) => (
          <div key={i} style={{ padding: "10px 12px", borderRadius: 8, borderLeft: `4px solid ${col(t.level)}`, background: "var(--card2)", fontSize: 15, lineHeight: 1.6 }}>
            <b>{t.title}</b><div>{t.text}</div>{t.href && <Link href={t.href} style={{ color: "#22D3EE", fontSize: 14.5 }}>去看看 →</Link>}
          </div>
        ))}
      </div>
    </Section>
  );
}
