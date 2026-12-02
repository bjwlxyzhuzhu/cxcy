"use client";
// 作品与获奖审核（管理端）：学生提交的作品版本、参赛获奖、阶段记录，由任课教师确认或退回。
// 教师只看到自己班级；管理端显示真实姓名。确认作品“已部署”前请先打开链接确认可以访问。
import { useCallback, useEffect, useState } from "react";
import { Section, Insight, Empty, C } from "@/components/ui/kit";
import { Btn, Tag, api, field } from "@/components/arena/ui";
import { ReviewTag } from "@/components/archive/shared";
import { WORK_STAGE_LABEL, AWARD_LEVEL_LABEL, stageOf } from "@/lib/curriculum";

type Item = { kind: "work" | "award" | "milestone"; id: string; account: string; name: string; class: string; title: string; detail: string; url: string; image: string; status: string; created_at: string };
const KIND = { work: { label: "作品版本", color: `color-mix(in srgb, #6D28D9, #fff var(--lift, 0%))` }, award: { label: "参赛获奖", color: `color-mix(in srgb, #15803D, #fff var(--lift, 0%))` }, milestone: { label: "阶段记录", color: `color-mix(in srgb, #B45309, #fff var(--lift, 0%))` } };

function describe(it: Item) {
  if (it.kind === "work") { const [stage, ...note] = it.detail.split("|"); return { title: it.title, sub: WORK_STAGE_LABEL[stage] || stage, note: note.join("|") }; }
  if (it.kind === "award") { const [kind, level, rank, date, ...note] = it.detail.split("|"); return { title: it.title, sub: `${kind === "award" ? "获奖" : "参赛"} · ${AWARD_LEVEL_LABEL[level] || level}${rank ? ` · ${rank}` : ""}${date ? ` · ${date}` : ""}`, note: note.join("|") }; }
  const [stage, ...t] = it.title.split("|");
  return { title: t.join("|"), sub: `阶段：${stageOf(stage)?.label || stage}`, note: it.detail };
}

export default function ReviewPanel() {
  const [status, setStatus] = useState("submitted");
  const [klass, setKlass] = useState("");
  const [data, setData] = useState<{ items: Item[]; pending: number; classes: string[] } | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    try { setData(await api(`/api/teacher/reviews?names=1&status=${status}&class=${encodeURIComponent(klass)}`)); } catch (e) { setMsg((e as Error).message); }
  }, [status, klass]);
  useEffect(() => { load(); }, [load]);

  const act = async (it: Item, decision: "confirmed" | "rejected") => {
    setMsg("");
    try { await api("/api/teacher/reviews", { body: { kind: it.kind, id: it.id, decision, note: notes[it.id] || "" } }); load(); }
    catch (e) { setMsg((e as Error).message); }
  };

  return (
    <Section title="作品与获奖审核" extra={
      <>
        <select style={{ ...field, width: "auto" }} value={klass} onChange={(e) => setKlass(e.target.value)}>
          <option value="">全部班级</option>{data?.classes.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
        <select style={{ ...field, width: "auto" }} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="submitted">待审核</option><option value="confirmed">已确认</option><option value="rejected">已退回</option><option value="all">全部</option>
        </select>
      </>
    }>
      <Insight>{data ? `${data.pending} 条待审核。` : ""}作品标为“已部署”时，请先打开链接确认能访问；获奖请核对证书。退回时写明原因，学生会看到。</Insight>
      {msg && <div style={{ color: C.danger, fontSize: 15, marginBottom: 10 }}>{msg}</div>}
      {data && !data.items.length && <Empty>没有记录。</Empty>}
      <div style={{ display: "grid", gap: 10 }}>
        {data?.items.map((it) => {
          const d = describe(it);
          return (
            <div key={`${it.kind}-${it.id}`} style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-start", border: "1px solid var(--line)", borderRadius: 12, padding: 12 }}>
              {it.image && <a href={it.image} target="_blank" rel="noopener noreferrer"><img src={it.image} alt="附图" style={{ width: 120, height: 84, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }} /></a>}
              <div style={{ flex: "1 1 280px", minWidth: 0 }}>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  <Tag color={KIND[it.kind].color}>{KIND[it.kind].label}</Tag>
                  <b style={{ fontSize: 16 }}>{d.title}</b>
                  <span style={{ fontSize: 14, color: "var(--mut)" }}>{d.sub}</span>
                </div>
                <div style={{ fontSize: 14, color: "var(--mut)", margin: "4px 0" }}>{it.class || "未分班"} · {it.name || "—"}（{it.account}）· {new Date(it.created_at).toLocaleString("zh-CN")}</div>
                {d.note && <div style={{ fontSize: 14.5, lineHeight: 1.6 }}>{d.note}</div>}
                {it.url && <a href={it.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14.5, color: C.accent, wordBreak: "break-all" }}>{it.url} ↗</a>}
              </div>
              <div style={{ display: "grid", gap: 6, minWidth: 220 }}>
                {it.status === "submitted" ? (
                  <>
                    <input style={field} placeholder="意见（退回时必填）" value={notes[it.id] || ""} onChange={(e) => setNotes({ ...notes, [it.id]: e.target.value })} />
                    <div style={{ display: "flex", gap: 8 }}>
                      <Btn small color={C.ok} onClick={() => act(it, "confirmed")}>确认</Btn>
                      <Btn small ghost color={C.danger} onClick={() => act(it, "rejected")}>退回</Btn>
                    </div>
                  </>
                ) : <ReviewTag status={it.status} />}
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}
