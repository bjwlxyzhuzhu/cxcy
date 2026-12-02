"use client";
// 作品广场：试用同学的智能体作品 → 发表点评 → 点评者和作品团队都获得贡献值；作品团队可以“有用并采纳”并回应。
// 点评对作品团队匿名；贡献值是课堂互动激励，不计入课程成绩（规则写在页面上，全部可追溯）。
import { useCallback, useEffect, useState } from "react";
import LearnChrome from "../learn/LearnChrome";
import { Section, Stat, StatRow, Insight, Empty, C, lift } from "@/components/ui/kit";
import { Btn, Tag, api, field } from "@/components/arena/ui";
import { WORK_STAGE_LABEL } from "@/lib/curriculum";

type Rv = { id?: string; n?: number; tried?: boolean; rating?: number | null; basis?: string; question?: string; highlight?: string; verdict?: string; reply?: string; valid?: boolean; hidden?: boolean };
type MyRv = { tried: number; rating: number | null; basis: string; question: string; highlight: string; verdict: string; reply: string } | null;
type Item = { id: string; title: string; version: string; url: string; stage: string; note: string; screenshot: string; project: string; mine: boolean; myReview: MyRv; stats: { reviews: number; tried: number; avg: number | null; adopted: number }; reviews: Rv[] };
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
  const list = tab === "all" ? (d.teacher ? d.items : others) : mine;
  const r = d.rules;

  return (
    <LearnChrome title="作品广场" subtitle="试用同学的智能体作品，用证据提问；点评者和被点评的团队都能获得贡献值">
      <div style={{ display: "grid", gap: 14 }}>
        {!d.teacher && (
          <StatRow>
            <Stat label="我的贡献值" value={d.points.total} color={C.orange} note="课堂互动激励，不计入课程成绩" />
            <Stat label="点评他人获得" value={d.points.given} color={C.accent} />
            <Stat label="作品被点评获得" value={d.points.received} color={C.primary} />
            <Stat label="采纳与回应获得" value={d.points.adopted} color={C.ok} />
          </StatRow>
        )}
        <Section>
          <Insight color={C.accent}>
            规则：亲手试用 + 打分 + 选问题类型 + 问题不少于 {r.minText} 个字 = 有效点评，点评者 +{r.given}（写了“最打动我的一点”再 +{r.highlight}，每天最多 {r.dailyGiven}）；
            作品团队每收到一条有效点评每人 +{r.received}（每个作品最多 {r.receivedCap}）；团队“有用并采纳”并写回应：点评者 +{r.adopted}，回应者 +{r.reply}。不能点评自己团队的作品；教师可隐藏不当点评，相关贡献值随之扣除。
          </Insight>
          <div style={{ display: "flex", gap: 6 }}>
            <Btn small ghost={tab !== "all"} onClick={() => setTab("all")}>{d.teacher ? `全部作品（${d.items.length}）` : `去试用（${others.length}）`}</Btn>
            {!d.teacher && <Btn small ghost={tab !== "mine"} onClick={() => setTab("mine")}>我的作品收到的点评（{mine.reduce((s, x) => s + x.stats.reviews, 0)}）</Btn>}
          </div>
        </Section>
        {!list.length && <Section><Empty>{tab === "mine" ? "你的团队还没有提交带链接的作品。到“我的成长档案 → 作品库”提交后，同学就能试用和点评。" : "还没有可试用的作品。同学们在成长档案提交带链接的作品后会出现在这里。"}</Empty></Section>}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,420px),1fr))", gap: 14 }}>
          {list.map((it) => <WorkCard key={it.id} it={it} teacher={d.teacher} onDone={load} minText={r.minText} />)}
        </div>
      </div>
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
    <div style={{ borderRadius: 12, border: "1px solid var(--line)", background: "var(--card)", padding: 14, display: "flex", flexDirection: "column", gap: 8, boxShadow: "var(--shadow)" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <b style={{ fontSize: 18 }}>🤖 {it.title}</b><Tag color={C.accent}>{it.version}</Tag><Tag color="#6D28D9">{WORK_STAGE_LABEL[it.stage] || it.stage}</Tag>
        {it.mine && <Tag color={C.orange}>我的团队</Tag>}
      </div>
      <div style={{ fontSize: 14.5, color: "var(--mut)" }}>项目：{it.project}{it.note ? ` · 最新改动：${it.note.slice(0, 60)}` : ""}</div>
      {it.screenshot && <img src={it.screenshot} alt={`${it.title} 截图`} style={{ width: "100%", maxHeight: 180, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} />}
      <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", fontSize: 15 }}>
        <a href={it.url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 800, color: "#22D3EE" }}>打开试用 ↗</a>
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
            <b>同学 #{x.n}</b>{x.tried && <Tag color={C.ok}>亲手试用</Tag>}{x.rating ? <span style={{ color: "#FACC15" }}>{"★".repeat(x.rating)}</span> : null}{x.basis && <Tag color="#1D4ED8">{x.basis}</Tag>}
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
