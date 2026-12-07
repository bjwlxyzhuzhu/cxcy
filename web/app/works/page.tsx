"use client";
// 作品广场：试用同学的智能体作品 → 发表点评 → 点评者和作品团队都获得贡献值；作品团队可以“有用并采纳”并回应。
// 点评对作品团队匿名；贡献值是课堂互动激励，不计入课程成绩（规则写在页面上，全部可追溯）。
import { useCallback, useEffect, useState } from "react";
import LearnChrome from "../learn/LearnChrome";
import { Section, Empty, C, lift } from "@/components/ui/kit";
import { Btn, Tag, api, field } from "@/components/arena/ui";
import { WORK_STAGE_LABEL } from "@/lib/curriculum";
type Rv = { id?: string; n?: number; tried?: boolean; rating?: number | null; basis?: string; question?: string; highlight?: string; verdict?: string; reply?: string; valid?: boolean; hidden?: boolean };
type MyRv = { tried: number; rating: number | null; basis: string; question: string; highlight: string; verdict: string; reply: string } | null;
type Team = { group_no: number | null; lead: string; members: string[]; count: number } | null;
type Item = { id: string; title: string; version: string; url: string; stage: string; note: string; screenshot: string; project: string; team: Team; mine: boolean; myReview: MyRv; stats: { reviews: number; tried: number; avg: number | null; adopted: number }; reviews: Rv[] };
type Data = { items: Item[]; points: { total: number; given: number; received: number; adopted: number }; rules: { given: number; highlight: number; dailyGiven: number; received: number; receivedCap: number; adopted: number; reply: number; minText: number }; teacher: boolean };
const BASIS = ["用户证据不足", "和现有工具区别不清", "真实使用数据少", "数据来源不明", "体验不顺", "隐私与伦理", "其他建议"];

export default function WorksPage() {
  const [d, setD] = useState<Data | null>(null);
  const [tab, setTab] = useState<"all" | "mine">("all");
  const [err, setErr] = useState("");
  const load = useCallback(async () => { try { setD(await api<Data>("/api/works")); setErr(""); } catch (e) { setErr((e as Error).message); } }, []);
  useEffect(() => { load(); }, [load]);
  if (err) return <LearnChrome title="作品广场"><Section>{/未登录/.test(err) ? "请先登录。" : err}</Section></LearnChrome>;
  if (!d) return <LearnChrome title="作品广场"><Section>加载中…</Section></LearnChrome>;
  const others = d.items.filter((x) => !x.mine), mine = d.items.filter((x) => x.mine);
  const byGroup = (a: Item, b: Item) => (a.team?.group_no ?? 99) - (b.team?.group_no ?? 99);
  const list = (tab === "all" ? (d.teacher ? d.items : others) : mine).slice().sort(byGroup);
  const r = d.rules;
  return (
    <LearnChrome title="作品广场" subtitle="试用同学的智能体作品，用证据提问；点评者和被点评的团队都能获得贡献值">
      <div style={{ display: "grid", gap: 16 }}>
        {/* 贡献值：一个大数 + 三段来源条 */}
        {!d.teacher && (() => {
          const parts = [["点评他人", d.points.given, "#38D6FF"], ["作品被点评", d.points.received, "#4F6BED"], ["采纳与回应", d.points.adopted, "#7EE2A8"]] as const;
          const sum = Math.max(1, parts.reduce((x, p) => x + p[1], 0));
          return (
            <section className="glass wk-hero">
              <div><div className="wk-k">我的贡献值</div><div className="wk-big">{d.points.total}</div><div className="wk-note">课堂互动激励，不计入课程成绩</div></div>
              <div style={{ flex: 1, minWidth: 260 }}>
                <div className="wk-bar">{parts.map(([l, v, c]) => v > 0 && <span key={l} style={{ width: `${(v / sum) * 100}%`, background: c }} title={`${l} ${v}`} />)}</div>
                <div className="wk-legend">{parts.map(([l, v, c]) => <span key={l}><i style={{ background: c }} />{l} <b>{v}</b></span>)}</div>
              </div>
            </section>
          );
        })()}
        {/* 规则画成三步：试用 → 点评 → 采纳 */}
        <section className="glass wk-flow" aria-label="贡献值规则">
          {[
            ["01", "亲手试用", "打开同学的作品真的用一用", ""],
            ["02", "有效点评", `打分 + 选问题类型 + 问题 ≥ ${r.minText} 字`, `你 +${r.given}（写亮点再 +${r.highlight}，每天最多 ${r.dailyGiven}）· 对方每人 +${r.received}`],
            ["03", "采纳回应", "对方团队“有用并采纳”并写回应", `你 +${r.adopted} · 回应者 +${r.reply}`],
          ].map(([n, t, sub, pts], i) => (
            <div key={n} className="wk-step">
              <b>{n}</b><div><div className="wk-t">{t}</div><div className="wk-s">{sub}</div>{pts && <div className="wk-p">{pts}</div>}</div>
              {i < 2 && <span className="wk-arrow" aria-hidden>→</span>}
            </div>
          ))}
          <div className="wk-rule">不能点评自己团队的作品；教师可隐藏不当点评，相关贡献值随之扣除。</div>
        </section>
        <div className="wk-seg" role="tablist">
          <button role="tab" aria-selected={tab === "all"} className={tab === "all" ? "on" : ""} onClick={() => setTab("all")}>{d.teacher ? `全部作品 ${d.items.length}` : `去试用 ${others.length}`}</button>
          {!d.teacher && <button role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>我的作品收到的点评 {mine.reduce((x, y) => x + y.stats.reviews, 0)}</button>}
        </div>
        {!list.length && <Section><Empty>{tab === "mine" ? "你的团队还没有提交带链接的作品。到“我的成长档案 → 作品库”提交后，同学就能试用和点评。" : "还没有可试用的作品。同学们在成长档案提交带链接的作品后会出现在这里。"}</Empty></Section>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,420px),1fr))", gap: 14 }}>
          {list.map((it) => <WorkCard key={it.id} it={it} teacher={d.teacher} onDone={load} minText={r.minText} />)}
        </div>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .wk-hero{border-radius:24px;padding:26px 32px;display:flex;align-items:center;gap:36px;flex-wrap:wrap}
        .wk-k{font-size:14px;color:var(--cyan);letter-spacing:.1em;font-weight:700}
        .wk-big{font-family:Consolas,monospace;font-size:64px;font-weight:800;line-height:1.1;background:linear-gradient(90deg,#4F6BED,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .wk-note{font-size:13.5px;color:var(--mut)}
        .wk-bar{height:16px;border-radius:999px;background:var(--card2);overflow:hidden;display:flex;border:1px solid var(--line)}
        .wk-bar span{height:100%}
        .wk-legend{display:flex;gap:18px;flex-wrap:wrap;margin-top:10px;font-size:14.5px;color:var(--mut)}
        .wk-legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px}.wk-legend b{color:var(--ink);font-family:Consolas,monospace}
        .wk-flow{border-radius:22px;padding:20px 24px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
        .wk-step{position:relative;display:flex;gap:12px;align-items:flex-start;padding:14px;border-radius:16px;background:var(--card2);border:1px solid var(--line)}
        .wk-step>b{font-family:Consolas,monospace;font-size:22px;background:linear-gradient(90deg,#4F6BED,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .wk-t{font-weight:800;font-size:16px}.wk-s{font-size:14px;color:var(--mut);margin-top:2px}.wk-p{font-size:13.5px;color:#15803D;margin-top:6px}
        .wk-arrow{position:absolute;right:-14px;top:50%;transform:translateY(-50%);color:var(--cyan);font-size:18px;z-index:1}
        .wk-rule{grid-column:1/-1;font-size:13.5px;color:var(--mut)}
        .wk-seg{display:flex;gap:4px;padding:4px;border-radius:14px;background:var(--card2);border:1px solid var(--line);justify-self:start;width:fit-content}
        .wk-seg button{border:0;background:transparent;color:var(--mut);font:inherit;font-weight:700;font-size:14.5px;padding:8px 16px;border-radius:10px;cursor:pointer}
        .wk-seg button.on{background:var(--pill);color:#fff}
        @media (max-width:900px){.wk-flow{grid-template-columns:1fr}.wk-arrow{display:none}}
      ` }} />
    </LearnChrome>
  );
}

function WorkCard({ it, teacher, onDone, minText }: { it: Item; teacher: boolean; onDone: () => void; minText: number }) {
  const mr = it.myReview;
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ tried: !!mr?.tried, rating: mr?.rating || 0, basis: mr?.basis || "", question: mr?.question || "", highlight: mr?.highlight || "" });
  const [msg, setMsg] = useState("");
  const submit = async () => {
    setMsg("");
    try {
      const r = await api<{ valid: boolean; points: { given: number }; hint: string }>("/api/works", { body: { action: "review", work_id: it.id, ...f } });
      setMsg(r.valid ? `✓ 已提交为有效点评${r.points.given ? `，贡献值 +${r.points.given}` : ""}` : `已保存。${r.hint}`); setOpen(false); onDone();
    } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div className="glass" style={{ borderRadius: 20, padding: 18, display: "flex", flexDirection: "column", gap: 10 }}>
      <Thumb it={it} />
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        {it.team?.group_no ? <span style={{ fontFamily: "Consolas,monospace", fontWeight: 800, fontSize: 14, padding: "2px 10px", borderRadius: 999, background: "rgba(56,214,255,.16)", color: "#0E7490", border: "1px solid rgba(56,214,255,.4)" }}>第 {it.team.group_no} 组</span>
          : <span style={{ fontSize: 13, padding: "2px 10px", borderRadius: 999, border: "1px dashed var(--line)", color: "var(--mut)" }}>未选组号</span>}
        <b style={{ fontSize: 18 }}>{it.title}</b><Tag color={C.accent}>{it.version}</Tag><Tag color="#2F5FD0">{WORK_STAGE_LABEL[it.stage] || it.stage}</Tag>
        {it.mine && <Tag color={C.orange}>我的团队</Tag>}
      </div>
      {it.team && (
        <div style={{ fontSize: 14.5, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontWeight: 800, color: "#B45309" }}>组长 {it.team.lead || "—"}</span>
          <span style={{ color: "var(--mut)" }}>· 组员 {it.team.members.length ? it.team.members.join("、") : "暂无"}</span>
          <span style={{ color: "var(--mut)" }}>（共 {it.team.count} 人）</span>
        </div>
      )}
      <div style={{ fontSize: 14.5, color: "var(--mut)" }}>项目：{it.project}{it.note ? ` · 最新改动：${it.note.slice(0, 60)}` : ""}</div>
      <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", fontSize: 15 }}>
        <a href={it.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 800, color: "#0891B2" }}>打开试用 ↗</a>
        <span>有效点评 <b>{it.stats.reviews}</b></span><span>亲手试用 <b>{it.stats.tried}</b></span>
        <span>有用程度 <b>{it.stats.avg ?? "—"}</b>{it.stats.avg ? " / 5" : ""}</span><span>被采纳 <b>{it.stats.adopted}</b></span>
      </div>
      {!it.mine && !teacher && it.reviews.length > 0 && <div style={{ fontSize: 14.5 }}>{it.reviews.map((x, i) => <div key={i}>👍 {x.highlight}</div>)}</div>}
      {!it.mine && !teacher && (
        mr?.verdict === "adopted"
          ? <div style={{ fontSize: 14.5, padding: 8, borderRadius: 8, background: "var(--card2)" }}><Tag color={C.ok}>你的点评已被采纳</Tag> 团队回应：{mr.reply}</div>
          : !open ? <div style={{ display: "flex", gap: 10, alignItems: "center" }}><Btn small onClick={() => setOpen(true)}>{mr ? "修改我的点评" : "试用后点评"}</Btn>{msg && <span style={{ fontSize: 14, color: msg.startsWith("✓") ? lift(C.ok) : lift(C.warn) }}>{msg}</span>}</div>
          : (
            <div style={{ display: "grid", gap: 8, padding: 10, borderRadius: 8, background: "var(--card2)" }}>
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 15 }}><input type="checkbox" checked={f.tried} onChange={(e) => setF({ ...f, tried: e.target.checked })} />我亲手试用过</label>
              <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 15 }}>有用程度：
                {[1, 2, 3, 4, 5].map((k) => <button key={k} onClick={() => setF({ ...f, rating: k })} style={{ fontSize: 18, background: "none", border: "none", cursor: "pointer", color: k <= f.rating ? "#FACC15" : "var(--mut)" }} aria-label={`${k} 分`}>★</button>)}
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {BASIS.map((b) => <button key={b} onClick={() => setF({ ...f, basis: b })} style={{ fontSize: 14, padding: "4px 10px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: `1.5px solid ${f.basis === b ? "#22D3EE" : "var(--line-strong)"}`, background: f.basis === b ? "color-mix(in srgb, #22D3EE 26%, transparent)" : "transparent", color: "var(--ink)" }}>{b}</button>)}
              </div>
              <textarea style={{ ...field, minHeight: 60 }} value={f.question} onChange={(e) => setF({ ...f, question: e.target.value })} placeholder={`你的问题或建议（不少于 ${minText} 个字）：如“真实用户用了几次？有使用记录吗？”`} />
              <input style={field} value={f.highlight} onChange={(e) => setF({ ...f, highlight: e.target.value })} placeholder="最打动我的一点（可选，多 1 点贡献值）" />
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}><Btn small onClick={submit}>提交点评</Btn><Btn small ghost onClick={() => setOpen(false)}>取消</Btn>{msg && <span style={{ fontSize: 14, color: lift(C.danger) }}>{msg}</span>}</div>
            </div>
          )
      )}
      {(it.mine || teacher) && <Received it={it} teacher={teacher} onDone={onDone} minText={minText} />}
    </div>
  );
}

function Received({ it, teacher, onDone, minText }: { it: Item; teacher: boolean; onDone: () => void; minText: number }) {
  const [reply, setReply] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const act = async (body: Record<string, unknown>) => { setMsg(""); try { await api("/api/works", { body }); onDone(); } catch (e) { setMsg((e as Error).message); } };
  if (!it.reviews.length) return <div style={{ fontSize: 14.5, color: "var(--mut)" }}>还没有点评。</div>;
  return (
    <div style={{ display: "grid", gap: 6, maxHeight: 360, overflowY: "auto" }}>
      {msg && <div style={{ fontSize: 14, color: lift(C.danger) }}>{msg}</div>}
      {it.reviews.map((x) => (
        <div key={x.id} style={{ padding: "8px 10px", borderRadius: 8, background: "var(--card2)", fontSize: 14.5, lineHeight: 1.6, opacity: x.hidden ? 0.5 : 1 }}>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <b>同学 #{x.n}</b>{x.tried && <Tag color={C.ok}>亲手试用</Tag>}{x.rating ? <span style={{ color: "#A16207" }}>{"★".repeat(x.rating)}</span> : null}{x.basis && <Tag color="#1D4ED8">{x.basis}</Tag>}
            {!x.valid && <Tag color={C.warn}>未达有效标准</Tag>}{x.verdict === "adopted" && <Tag color={C.ok}>已采纳</Tag>}{x.hidden && <Tag color={C.danger}>已隐藏</Tag>}
            {teacher && <button onClick={() => act({ action: "hide", review_id: x.id, hidden: !x.hidden })} style={{ marginLeft: "auto", fontSize: 13, background: "none", border: "1px solid var(--line)", borderRadius: 6, color: "var(--ink)", cursor: "pointer", padding: "1px 8px", fontFamily: "inherit" }}>{x.hidden ? "恢复" : "隐藏"}</button>}
          </div>
          {x.question && <div>❓ {x.question}</div>}{x.highlight && <div>👍 {x.highlight}</div>}
          {x.verdict === "adopted" ? <div style={{ color: lift(C.ok) }}>团队回应：{x.reply}</div> : it.mine && x.valid && (
            <div style={{ display: "flex", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
              <input style={{ ...field, flex: "1 1 220px", padding: "6px 10px" }} value={reply[x.id!] || ""} onChange={(e) => setReply({ ...reply, [x.id!]: e.target.value })} placeholder={`回应：改了什么、依据是什么（不少于 ${minText} 个字）`} />
              <Btn small color={C.ok} onClick={() => act({ action: "adopt", review_id: x.id, reply: reply[x.id!] || "" })}>有用并采纳</Btn>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/**
 * 作品缩略图：优先用组长上传的截图；没有截图时自动识别——
 * 作品网页有分享图（og:image）就用分享图；网页允许嵌入时缩小显示网页首屏；都没有时画一张带题目和网址的封面。
 */
type Pv = { title: string; image: string; frameable: boolean; host: string; ok: boolean };
const pvCache = new Map<string, Promise<Pv | null>>();
function Thumb({ it }: { it: Item }) {
  const [pv, setPv] = useState<Pv | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (it.screenshot) return;
    let live = true;
    if (!pvCache.has(it.id)) pvCache.set(it.id, fetch(`/api/works/thumb?id=${encodeURIComponent(it.id)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
    pvCache.get(it.id)!.then((v) => { if (live) setPv(v); });
    return () => { live = false; };
  }, [it.id, it.screenshot]);
  const H = 170;
  const frame: React.CSSProperties = { position: "relative", height: H, borderRadius: 12, overflow: "hidden", border: "1px solid var(--line)", background: "var(--card2)", display: "block" };
  const img = it.screenshot || (!bad && pv?.image) || "";
  let host = pv?.host || "";
  try { host = host || new URL(it.url).host; } catch { /* 网址不合法 */ }
  // 页面是 https 时，http 的作品网页嵌不进来（浏览器会拦），直接用封面
  const canFrame = !img && pv?.frameable && !(typeof window !== "undefined" && window.location.protocol === "https:" && it.url.startsWith("http:"));
  return (
    <a href={it.url} target="_blank" rel="noopener noreferrer" style={frame} aria-label={`打开 ${it.title}`}>
      {img ? <img src={img} alt={`${it.title} 缩略图`} onError={() => setBad(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        : canFrame ? (
          <iframe src={it.url} title={`${it.title} 预览`} loading="lazy" tabIndex={-1} sandbox="allow-scripts allow-same-origin"
            style={{ width: "400%", height: H * 4, border: 0, transform: "scale(.25)", transformOrigin: "0 0", pointerEvents: "none", background: "#fff" }} />
        ) : (
          <div style={{ position: "absolute", inset: 0, display: "grid", alignContent: "center", justifyItems: "center", gap: 6, padding: 16, textAlign: "center",
            background: "linear-gradient(135deg, rgba(56,214,255,.22), rgba(139,123,255,.28))" }}>
            <b style={{ fontSize: 34, lineHeight: 1, color: "#1E3A8A" }}>{[...(it.title || "作品")].slice(0, 2).join("")}</b>
            <span style={{ fontSize: 14.5, fontWeight: 700, color: "#1F2937" }}>{(pv?.title || it.title).slice(0, 28)}</span>
            <span style={{ fontSize: 12.5, color: "#475569", fontFamily: "Consolas,monospace" }}>{pv === null && !it.screenshot ? "正在识别…" : host}</span>
          </div>
        )}
      <span style={{ position: "absolute", right: 8, bottom: 8, fontSize: 12.5, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: "rgba(15,23,42,.72)", color: "#fff" }}>
        {it.screenshot ? "截图" : img ? "自动识别" : canFrame ? "网页预览" : "封面"} · 点击试用
      </span>
    </a>
  );
}
