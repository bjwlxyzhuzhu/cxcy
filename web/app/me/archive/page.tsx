"use client";
// 我的成长档案：一条生命线（定方向 → 参赛获奖，9 个阶段）+ 智能体作品库（版本链）+ 参赛获奖 + 阶段记录 + 证据意识前后测。
// 档案挂在学生账号上，跨学期、跨课程一直保留；作品部署、应用记录、获奖需教师确认后才计入。
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import LearnChrome from "../../learn/LearnChrome";
import { Section, Empty, C, lift } from "@/components/ui/kit";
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
  const [tab, setTab] = useState<"works" | "awards" | "ms">("works");
  const load = useCallback(async () => {
    try { setData(await api<Data>("/api/me/archive")); setErr(""); } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  // 我在小组里的分工（区分个人贡献，不计分）
  const [team, setTeam] = useState<{ group_no: number | null; duty: string; lead: boolean } | null>(null);
  useEffect(() => { fetch("/api/auth/me").then((r) => r.json()).then((j) => setTeam(j.team || null)).catch(() => {}); }, []);
  const groups = useMemo(() => {
    const m = new Map<string, Work[]>();
    for (const w of data?.works || []) m.set(w.title, [...(m.get(w.title) || []), w]);
    return [...m.entries()].map(([title, vs]) => ({ title, versions: vs.slice().sort((a, b) => (a.created_at < b.created_at ? -1 : 1)) }));
  }, [data]);
  if (err) return <LearnChrome title="成长档案"><Section>{/未登录/.test(err) ? "请先登录。" : err}</Section></LearnChrome>;
  if (!data) return <LearnChrome title="成长档案"><Section>加载中…</Section></LearnChrome>;
  const reached = data.stages.filter((s) => s.status === "done").length;
  const current = data.stages.find((s) => s.status !== "done");
  const deployed = new Set(data.works.filter((w) => w.status === "confirmed" && (w.stage === "deployed" || w.stage === "in_use")).map((w) => w.title)).size;
  const honors = data.awards.filter((a) => a.status === "confirmed");
  const LEN = 2 * Math.PI * 50;
  const nWorks = data.works.filter((w) => w.status !== "rejected").length;
  const tabs: [typeof tab, string, number][] = [["works", "作品库", groups.length], ["awards", "参赛与获奖", data.awards.length], ["ms", "阶段记录", data.milestones.length]];
  return (
    <LearnChrome title="成长档案" subtitle="从定方向到参赛获奖，每一步都留在这里；跨学期一直保留">
      <div style={{ display: "grid", gap: 20 }}>
        {/* 主角：生命线进度 + 还没完成的最早一步；其他数字收成一行小字 */}
        <section className="glass ar-hero">
          <div className="ar-ring" aria-label={`生命线已完成 ${reached} / 9 个阶段`}>
            <svg viewBox="0 0 120 120"><defs><linearGradient id="arg" x1="0" x2="1"><stop offset="0" stopColor="#8B7BFF" /><stop offset="1" stopColor="#38D6FF" /></linearGradient></defs>
              <circle cx="60" cy="60" r="50" stroke="var(--line)" strokeWidth="10" fill="none" />
              <circle cx="60" cy="60" r="50" stroke="url(#arg)" strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray={LEN} strokeDashoffset={LEN * (1 - reached / 9)} /></svg>
            <div><b>{reached}/9</b><small>生命线阶段</small></div>
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="ar-k">{data.project ? `项目 · ${data.project.name}` : "还没有项目"}
              {team && <span className="ar-duty">{team.group_no ? `第 ${team.group_no} 组 · ` : ""}{team.duty ? `我的分工：${team.duty}` : <Link href="/studio">还没填分工 →</Link>}</span>}
            </div>
            <h2 className="ar-h">{current ? <>下一站：<em>{String(current.no).padStart(2, "0")}</em>{current.label}</> : "九个阶段全部点亮"}</h2>
            <p className="ar-p">{current ? `${stageOf(current.key)?.goal}。完成标志：${stageOf(current.key)?.doneWhen}。` : "继续用作品参赛、落地，新的记录会一直留在这里。"}</p>
            {!data.project && <Link href="/studio" style={{ color: "var(--cyan)", fontSize: 15 }}>去“我的项目”新建 →</Link>}
          </div>
        </section>
        {/* 9 个阶段：一条线，完成的点亮、当前的发光；悬停看完成标志 */}
        <section className="glass ar-line">
          <div className="ar-steps" style={{ ["--p" as string]: Math.max(0, ((current ? current.no : 9) - 1) / 8) }}>
            {data.stages.map((s) => {
              const g = stageOf(s.key)!;
              const cls = s.status === "done" ? "ok" : current && s.key === current.key ? "cur" : s.status === "doing" ? "doing" : "";
              return (
                <div key={s.key} className={"ar-st " + cls} title={`完成标志：${g.doneWhen}`}>
                  <b>{String(s.no).padStart(2, "0")}</b>{s.label}
                  <small>{s.status === "done" ? d10(s.at) : cls === "cur" ? "下一站" : s.status === "doing" ? "进行中" : "\u00a0"}</small>
                </div>
              );
            })}
          </div>
        </section>
        {/* 三类评价一张图：过程性看走了多远，增值性看前后测变化，终结性看交付了什么 */}
        {(() => {
          const pre = data.tests.pre?.score ?? null, post = data.tests.post?.score ?? null;
          const gain = pre != null && post != null ? Math.round((post - pre) * 10) / 10 : null;
          return (
            <section className="glass ar-eval" aria-label="三类评价">
              <div className="ar-ev">
                <div className="ar-evk">过程性 · 生命线</div>
                <div className="ar-evbig">{reached}<small>/9 阶段</small></div>
                <div className="ar-seg">{Array.from({ length: 9 }).map((_, i) => <i key={i} className={i < reached ? "on" : ""} />)}</div>
                <div className="ar-evn">每个阶段由真实记录点亮</div>
              </div>
              <div className="ar-ev">
                <div className="ar-evk">增值性 · 证据意识</div>
                {[["前测", pre, "第 1 次课"], ["后测", post, "第 22 次课"]].map(([l, v, w]) => (
                  <div key={l as string} className="ar-bar"><span>{l as string}</span><div><i style={{ width: `${(v as number | null) ?? 0}%` }} className={l === "后测" ? "post" : ""} /></div><b>{v != null ? v : "—"}</b>{v == null && <small>{w as string}</small>}</div>
                ))}
                <div className="ar-evn">{gain != null ? <>变化 <b className={gain >= 0 ? "up" : "down"}>{gain >= 0 ? "+" : ""}{gain}</b> 分（百分制）</> : "前后测都做完才显示变化"}</div>
              </div>
              <div className="ar-ev">
                <div className="ar-evk">终结性 · 交付</div>
                <div className="ar-evrow">
                  <div><b>{groups.length}</b><span>作品</span></div>
                  <div><b>{nWorks}</b><span>版本</span></div>
                  <div><b>{deployed}</b><span>已部署</span></div>
                  <div><b>{honors.length}</b><span>荣誉</span></div>
                </div>
                <div className="ar-evn">已部署需教师打开确认；获奖只进档案</div>
              </div>
            </section>
          );
        })()}
        {/* 作品 / 获奖 / 阶段记录：三选一，不再一次全铺开 */}
        <div id="works">
          <div className="ar-tabs" role="tablist">
            {tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}<span>{n}</span></button>)}
          </div>
          {tab === "works" && <WorksSection groups={groups} onSaved={load} />}
          {tab === "awards" && <AwardsSection awards={data.awards} onSaved={load} />}
          {tab === "ms" && <MilestoneSection items={data.milestones} onSaved={load} />}
        </div>
        <Tips />
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .ar-eval{border-radius:22px;padding:22px 26px;display:grid;grid-template-columns:repeat(3,1fr);gap:22px}
        .ar-ev{display:grid;gap:10px;align-content:start;padding-right:18px;border-right:1px solid var(--line)}
        .ar-ev:last-child{border-right:0;padding-right:0}
        .ar-evk{font-size:13.5px;color:var(--cyan);letter-spacing:.08em;font-weight:700}
        .ar-evbig{font-family:Consolas,monospace;font-size:40px;font-weight:800;line-height:1}.ar-evbig small{font-size:15px;color:var(--mut);margin-left:6px;font-family:inherit}
        .ar-seg{display:grid;grid-template-columns:repeat(9,1fr);gap:4px}.ar-seg i{height:10px;border-radius:3px;background:var(--card2);border:1px solid var(--line)}.ar-seg i.on{background:linear-gradient(90deg,#8B7BFF,#38D6FF);border-color:transparent}
        .ar-evn{font-size:13.5px;color:var(--mut)}.ar-evn b.up{color:#7EE2A8}.ar-evn b.down{color:#FFB27A}
        .ar-bar{display:grid;grid-template-columns:40px 1fr 48px;align-items:center;gap:8px;font-size:14px;color:var(--mut)}
        .ar-bar>div{height:14px;border-radius:999px;background:var(--card2);border:1px solid var(--line);overflow:hidden}
        .ar-bar i{display:block;height:100%;background:#8B7BFF;border-radius:999px}.ar-bar i.post{background:#38D6FF}
        .ar-bar b{font-family:Consolas,monospace;color:var(--ink);text-align:right}.ar-bar small{grid-column:2/4;font-size:12.5px;margin-top:-6px}
        .ar-evrow{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center}
        .ar-evrow div{padding:8px 0;border-radius:12px;background:var(--card2)}.ar-evrow b{display:block;font-family:Consolas,monospace;font-size:24px}.ar-evrow span{font-size:12.5px;color:var(--mut)}
        @media (max-width:900px){.ar-eval{grid-template-columns:1fr}.ar-ev{border-right:0;padding-right:0}}
        .ar-duty{margin-left:10px;font-size:13px;padding:2px 10px;border-radius:999px;background:rgba(255,184,107,.14);border:1px solid rgba(255,184,107,.4);color:#FFD18A}
        .ar-duty a{color:#FFD18A}
        .ar-hero{border-radius:24px;padding:32px 40px;display:flex;gap:36px;align-items:center}
        .ar-ring{flex:none;width:170px;height:170px;position:relative}
        .ar-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
        .ar-ring>div{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
        .ar-ring b{font-size:42px;font-family:Consolas,monospace;line-height:1}
        .ar-ring small{font-size:13.5px;color:var(--mut);margin-top:6px}
        .ar-k{font-size:14px;color:var(--cyan);letter-spacing:.1em;font-weight:700}
        .ar-h{font-size:34px;margin:8px 0 6px;line-height:1.25;color:var(--ink)}
        .ar-h em{font-style:normal;font-family:Consolas,monospace;margin:0 10px 0 4px;background:linear-gradient(90deg,#8B7BFF,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .ar-p{color:var(--mut);font-size:16px;line-height:1.7}
        .ar-nums{display:flex;flex-wrap:wrap;gap:8px 22px;margin-top:16px;padding-top:14px;border-top:1px solid var(--line);font-size:14.5px;color:var(--mut)}
        .ar-nums b{color:var(--ink);font-size:16px;margin:0 2px}
        .ar-line{border-radius:24px;padding:24px 28px 18px}
        .ar-steps{position:relative;display:grid;grid-template-columns:repeat(9,1fr)}
        .ar-steps::before,.ar-steps::after{content:"";position:absolute;left:5.55%;top:22px;height:4px;border-radius:4px}
        .ar-steps::before{right:5.55%;background:var(--line)}
        .ar-steps::after{width:calc(88.9% * var(--p,0));background:linear-gradient(90deg,#8B7BFF,#38D6FF)}
        .ar-st{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:15px;color:var(--mut);text-align:center;cursor:default}
        .ar-st b{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;font-family:Consolas,monospace;font-size:15px;background:#0c0f2a;border:2px solid var(--line)}
        .ar-st.ok{color:var(--ink)}.ar-st.ok b{background:#7C6BFF;border-color:#7C6BFF;color:#fff}
        .ar-st.doing b{border-color:#7C6BFF}
        .ar-st.cur{color:var(--ink);font-weight:700}
        .ar-st.cur b{border:3px solid #38D6FF;color:#38D6FF;box-shadow:0 0 0 8px rgba(56,214,255,.18),0 0 30px rgba(56,214,255,.55)}
        .ar-st small{font-size:12.5px;color:var(--mut);font-weight:400}
        .ar-tabs{display:inline-flex;gap:4px;padding:5px;border-radius:16px;background:var(--glass);border:1px solid var(--line);margin-bottom:12px;-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}
        .ar-tabs button{display:inline-flex;align-items:center;gap:8px;height:42px;padding:0 18px;border-radius:12px;border:0;background:none;color:var(--mut);font:inherit;font-size:15px;font-weight:600;cursor:pointer}
        .ar-tabs button span{font-family:Consolas,monospace;font-size:13px;padding:1px 8px;border-radius:999px;background:var(--glass2)}
        .ar-tabs button.on{background:var(--pill);color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.3)}
        .ar-note{color:var(--mut);font-size:14px;line-height:1.7;margin:0 0 14px}
        @media (max-width:1000px){.ar-hero{flex-wrap:wrap}.ar-steps{grid-template-columns:repeat(5,1fr);row-gap:16px}.ar-steps::before,.ar-steps::after{display:none}}
      ` }} />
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
    <Section extra={<Btn small onClick={() => { setOpen(!open); setMsg(""); }}>{open ? "收起" : "＋ 提交作品 / 新版本"}</Btn>}>
      <p className="ar-note">每次更新都提交一个新版本，旧版本保留不能改，形成迭代链。作品放在哪里由你决定，这里只记链接；老师打开链接确认后才算“已部署”。</p>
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
    <Section extra={<Btn small color={C.ok} onClick={() => { setOpen(!open); setMsg(""); }}>{open ? "收起" : "＋ 登记参赛 / 获奖"}</Btn>}>
      <p className="ar-note">课程结束后也可以继续登记。教师审核通过后进入“荣誉馆”。获奖只进档案，不计入课程成绩。</p>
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
    <Section extra={<Btn small ghost onClick={() => { setOpen(!open); setMsg(""); }}>{open ? "收起" : "＋ 写一条阶段记录"}</Btn>}>
      <p className="ar-note">平台记不到的真实进展（如在企业、景区的试用，真实用户数，合作意向）写在这里，教师确认后点亮对应阶段。</p>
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
    <details className="glass" style={{ borderRadius: 20, padding: "18px 22px" }}>
      <summary style={{ cursor: "pointer", fontSize: 16, fontWeight: 700 }}>给你的学习建议（{items.length} 条）<span style={{ fontSize: 13.5, color: "var(--mut)", fontWeight: 400, marginLeft: 10 }}>按你的作答、作品与闯关记录生成，不打分</span></summary>
      <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 8 }}>
        {items.map((t, i) => (
          <div key={i} style={{ padding: "10px 12px", borderRadius: 8, borderLeft: `4px solid ${col(t.level)}`, background: "var(--card2)", fontSize: 15, lineHeight: 1.6 }}>
            <b>{t.title}</b><div>{t.text}</div>{t.href && <Link href={t.href} style={{ color: "#22D3EE", fontSize: 14.5 }}>去看看 →</Link>}
          </div>
        ))}
      </div>
    </details>
  );
}
