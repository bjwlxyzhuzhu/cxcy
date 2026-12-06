"use client";
import { useCallback, useEffect, useState } from "react";
import { Btn, api } from "@/components/arena/ui";
import { Avatar, Speech, Banner, Stage, C, ARCADE, MONO } from "@/components/arena/battle";
import { HYP_COLOR, HYP_LABEL, SEATS, avatarOf, seatAvatar, type HypStatus } from "@/lib/arenaShared";

// 假设回放：在教师大屏上按时间顺序重放一条假设——交锋原话 → 写下假设 → 证伪修正 / 现实验证。
// 只读回放，“被追问证据”次数只是画面提示，不计分。

type Step =
  | { kind: "turn"; at: string; speaker: "student" | "agent"; seat: number; persona: string; role_type: string; content: string; cites: boolean; demands: boolean }
  | { kind: "hypothesis" | "falsify" | "verify_submit" | "verify" | "open"; at: string; seat: number; points: number };
type Item = { id: string; team: string; round: number; text: string; status: string; persona: string; pressed: number };
type Replay = {
  id: string; team: string; venture: string; round: number; text: string; status: string; seat: number;
  persona: null | { label: string; role_type: string; kind: string };
  reason: string; revision: string; evidence: string; evidence_url: string; review_note: string;
  pressed: number; cited: number; steps: Step[];
};
type Data = { list: Item[]; replay: Replay | null };

const STEP_MS = 2800;
const seatName = (s: number) => SEATS[((s % SEATS.length) + SEATS.length) % SEATS.length];
const hc = (s: string) => HYP_COLOR[s as HypStatus] || C.mut;
const hl = (s: string) => HYP_LABEL[s as HypStatus] || s;
const clip = (t: string, n = 120) => (t.length > n ? t.slice(0, n) + "…" : t);

export default function ReplayView({ matchId }: { matchId: string }) {
  const [d, setD] = useState<Data | null>(null);
  const [hyp, setHyp] = useState("");
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [err, setErr] = useState("");

  const load = useCallback(async (h: string) => {
    try {
      const r = await api<Data>(`/api/arena/replay?id=${matchId}${h ? `&hyp=${h}` : ""}`);
      setD(r); setErr(""); setI(0); setPlaying(true);
      if (r.replay) setHyp(r.replay.id);
    } catch (e) { setErr((e as Error).message); }
  }, [matchId]);
  useEffect(() => { load(""); }, [load]);

  const R = d?.replay;
  // 假设仍待验证时，结尾补一帧“带回现实”（画面提示，不是数据库里的事件）
  const steps: Step[] = R ? (R.status === "pending" ? [...R.steps, { kind: "open", at: "", seat: R.seat, points: 0 }] : R.steps) : [];
  const total = steps.length;
  useEffect(() => {
    if (!playing || !total) return;
    if (i >= total - 1) { setPlaying(false); return; }
    const t = setTimeout(() => setI((x) => x + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [playing, i, total]);

  if (err) return <div style={{ color: "#f87171", fontSize: 15, marginTop: 14 }}>{err}</div>;
  if (!d) return <div style={{ color: C.mut, fontSize: 15, marginTop: 14 }}>加载回放…</div>;
  if (!d.list.length || !R) return <div style={{ ...ARCADE, color: C.ink, fontSize: 26, marginTop: 30, textAlign: "center" }}>这一局还没有写下假设，暂无可回放的内容</div>;

  const shown = steps.slice(0, i + 1);
  const cur = steps[i];
  const turns = shown.filter((s): s is Extract<Step, { kind: "turn" }> => s.kind === "turn").slice(-2);
  const events = shown.filter((s) => s.kind !== "turn");
  const pressedSoFar = shown.filter((s) => s.kind === "turn" && s.speaker === "agent" && s.demands).length;
  const citedSoFar = shown.filter((s) => s.kind === "turn" && s.speaker === "student" && s.cites).length;

  const BANNER: Record<string, { text: string; color: string }> = {
    hypothesis: { text: "写下假设", color: C.amber },
    falsify: { text: "证伪并修正", color: "#f87171" },
    verify_submit: { text: "带回现实验证", color: C.violet },
    verify: { text: "现实已验证", color: C.green },
    open: { text: "带回现实 · 下周补证据", color: C.amber },
  };
  const banner = cur.kind === "turn"
    ? (cur.speaker === "agent" && cur.demands ? { text: "拿出证据", color: "#ffffff" } : cur.speaker === "student" && cur.cites ? { text: "证据命中", color: C.green } : null)
    : BANNER[cur.kind];

  // 结果卡：随时间线逐步亮出
  const card = (title: string, color: string, body: React.ReactNode, key: string) => (
    <div key={key} className="bt-cap" style={{ border: `2px solid ${color}`, borderRadius: 12, background: C.panel, padding: "12px 16px", color: C.ink }}>
      <div style={{ fontSize: 15, fontWeight: 900, color }}>{title}</div>
      <div style={{ fontSize: 20, lineHeight: 1.5, marginTop: 4 }}>{body}</div>
    </div>
  );
  const cards = events.map((e, k) => {
    if (e.kind === "hypothesis") return card(`第 ${R.round} 轮 · ${R.team} · ${seatName(e.seat)} 写下假设`, C.amber, <>“{R.text}”</>, "h" + k);
    if (e.kind === "falsify") return card("证伪并修正", "#f87171", <><div>为什么不成立：{R.reason || "—"}</div><div style={{ color: C.green }}>改成：{R.revision || "—"}</div></>, "f" + k);
    if (e.kind === "verify_submit") return card("带回现实验证 · 提交证据", C.violet, <>{clip(R.evidence, 160)}</>, "s" + k);
    if (e.kind === "verify") return card(`现实已验证 · 教师确认${e.points ? ` +${e.points}` : ""}`, C.green, <>{R.review_note ? `教师点评：${R.review_note}` : "证据经教师确认"}</>, "v" + k);
    return card("待验证", C.amber, <>这条假设还没有现实证据：下周带着证据回来，或者证伪它。</>, "o" + k);
  });

  const agentTurn = [...turns].reverse().find((t) => t.speaker === "agent");
  const stuTurn = [...turns].reverse().find((t) => t.speaker === "student");
  const opp = agentTurn ? { label: agentTurn.persona, role_type: agentTurn.role_type } : R.persona;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "380px minmax(0,1fr)", gap: 14, marginTop: 14, alignItems: "start" }}>
      {/* 左：本局全部假设，按被追问次数排序 */}
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ fontSize: 15, color: C.mut }}>本局假设 {d.list.length} 条 · 按被追问证据次数排序</div>
        {d.list.map((h) => (
          <button key={h.id} onClick={() => load(h.id)} aria-pressed={h.id === hyp}
            style={{ textAlign: "left", fontFamily: "inherit", cursor: "pointer", borderRadius: 12, padding: "10px 14px", color: C.ink,
              background: h.id === hyp ? "rgba(56,214,238,.14)" : C.panel, border: `2px solid ${h.id === hyp ? C.cyan : C.line}` }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, color: C.mut }}>
              <span>{h.team} · 第 {h.round} 轮</span>
              <span style={{ marginLeft: "auto", fontWeight: 800, color: hc(h.status) }}>{hl(h.status)}</span>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.45, marginTop: 4 }}>{clip(h.text, 60)}</div>
            <div style={{ fontSize: 13, color: C.mut, marginTop: 4 }}>被追问证据 <b style={{ ...MONO, color: C.orange }}>{h.pressed}</b> 次{h.persona ? ` · ${h.persona}` : ""}</div>
          </button>
        ))}
      </div>

      {/* 右：回放舞台 */}
      <Stage tint="#2A1B4E" floorBottom={0} floorH={200} style={{ padding: "18px 26px", minHeight: 780, color: C.ink }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div style={{ ...ARCADE, fontSize: 30, color: C.amber }}>假设回放</div>
          <span style={{ fontSize: 17, color: C.mut }}>{R.team}{R.venture ? ` · ${R.venture}` : ""}</span>
          <span style={{ marginLeft: "auto", fontSize: 15, fontWeight: 800, color: hc(R.status), border: `2px solid ${hc(R.status)}`, borderRadius: 999, padding: "3px 14px" }}>{hl(R.status)}</span>
          <Btn small color="#5B4BDB" onClick={() => { if (i >= total - 1) setI(0); setPlaying(!playing || i >= total - 1); }}>{playing ? "⏸ 暂停" : i >= total - 1 ? "↺ 重播" : "▶ 播放"}</Btn>
        </div>
        {/* 进度：每一步一个刻度，可点选跳转 */}
        <div style={{ display: "flex", gap: 6, marginTop: 12 }}>
          {steps.map((s, k) => (
            <button key={k} aria-label={`第 ${k + 1} 步`} onClick={() => { setI(k); setPlaying(false); }}
              style={{ flex: 1, height: 10, borderRadius: 5, border: 0, cursor: "pointer", padding: 0,
                background: k <= i ? (s.kind === "turn" ? (s.speaker === "agent" ? C.orange : C.cyan) : BANNER[s.kind]?.color || C.amber) : "#26324F" }} />
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 440px", gap: 22, marginTop: 18, alignItems: "start" }}>
          {/* 交锋原话：最近两句，学生在左、对手在右 */}
          <div style={{ position: "relative", minHeight: 560 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 14 }}>
              <Avatar src={seatAvatar(stuTurn?.seat ?? R.seat)} size={64} alt="" ring={C.cyan} />
              <div style={{ fontSize: 18, fontWeight: 800 }}>{R.team} · {seatName(stuTurn?.seat ?? R.seat)}</div>
              <span style={{ ...ARCADE, color: C.amber, fontSize: 22, margin: "0 auto" }}>VS</span>
              <div style={{ fontSize: 18, fontWeight: 800, textAlign: "right" }}>{opp?.label || "对手"}</div>
              <Avatar src={avatarOf(opp?.role_type || "judge")} size={64} alt="" ring={C.orange} />
            </div>
            {turns.length === 0 && <div style={{ fontSize: 18, color: C.mut }}>这一轮没有留下交锋原话。</div>}
            <div style={{ display: "grid", gap: 14 }}>
              {turns.map((t) => (
                <div key={t.at + t.content} style={{ width: "78%", justifySelf: t.speaker === "student" ? "start" : "end" }}>
                  <Speech color={t.speaker === "student" ? C.cyan : C.orange} fs={24}
                    name={t.speaker === "student" ? `${seatName(t.seat)}${t.cites ? " · 带证据" : ""}` : `${t.persona}${t.demands ? " · 追问证据" : ""}`}>
                    <span style={{ color: C.ink }}>{clip(t.content, 110)}</span>
                  </Speech>
                </div>
              ))}
            </div>
            {banner && (
              <div style={{ position: "absolute", left: 0, right: 0, bottom: 30, textAlign: "center", pointerEvents: "none" }}>
                <Banner key={i} text={banner.text} color={banner.color} stroke={banner.color === "#ffffff" ? C.orange : "#0A1024"} size={64} />
              </div>
            )}
          </div>
          {/* 假设与结果卡 */}
          <div style={{ display: "grid", gap: 12 }}>
            {cards.length === 0 && <div style={{ fontSize: 17, color: C.mut, border: `2px dashed ${C.line}`, borderRadius: 12, padding: 16 }}>交锋进行中…假设会在这里出现</div>}
            {cards}
          </div>
        </div>

        <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap", marginTop: 10, fontSize: 18 }}>
          <span>被追问证据 <b style={{ ...MONO, color: C.orange }}>{pressedSoFar}</b> 次</span>
          <span>带证据回应 <b style={{ ...MONO, color: C.green }}>{citedSoFar}</b> 次</span>
          <span style={{ color: C.mut }}>第 {Math.min(i + 1, total)} / {total} 步</span>
          <span style={{ marginLeft: "auto", color: C.mut, fontSize: 16 }}>分身是假设，不是证据 · 计分只认证据</span>
        </div>
      </Stage>
    </div>
  );
}
