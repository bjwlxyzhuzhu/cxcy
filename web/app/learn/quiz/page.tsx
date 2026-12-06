"use client";
// 习题训练：省级精品课件配套 1000 题（10 个模块 × 100 题，单选/多选/判断）。
// 只做自测，不入库、不计分（计分只认证据）；成绩只留在本页，刷新即清空。
import { useEffect, useMemo, useState } from "react";
import LearnChrome from "../LearnChrome";
import { Section, C, btn, tint } from "@/components/ui/kit";

type Q = { id: string; type: "single" | "multiple" | "judge"; moduleId: string; moduleName: string; stem: string; options: string[]; answer: number[]; explanation: string; difficulty: string };
type Meta = { modules: { id: string; name: string; total: number }[] };
const TYPE_NAME = { single: "单选", multiple: "多选", judge: "判断" } as const;
const ABC = "ABCDEFGH";

function shuffle<T>(a: T[]) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
const same = (a: number[], b: number[]) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);

export default function QuizPage() {
  const [bank, setBank] = useState<Q[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [err, setErr] = useState("");
  const [mod, setMod] = useState("");
  const [count, setCount] = useState(10);
  const [mode, setMode] = useState<"practice" | "test">("practice");
  const [paper, setPaper] = useState<Q[] | null>(null);
  const [picks, setPicks] = useState<Record<string, number[]>>({});
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch("/library/quiz/questions.json").then((r) => r.json())
      .then((d) => { setBank(d.items || []); setMeta(d.meta || null); })
      .catch(() => setErr("题库加载失败，请刷新重试"));
  }, []);

  const start = () => {
    const pool = bank.filter((q) => !mod || q.moduleId === mod);
    setPaper(shuffle(pool).slice(0, count)); setPicks({}); setChecked({}); setDone(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const toggle = (q: Q, i: number) => {
    if (done || checked[q.id]) return;
    setPicks((p) => {
      const cur = p[q.id] || [];
      if (q.type === "multiple") return { ...p, [q.id]: cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i] };
      return { ...p, [q.id]: [i] };
    });
  };

  const result = useMemo(() => {
    if (!paper) return null;
    const by = new Map<string, { name: string; ok: number; n: number }>();
    let ok = 0;
    for (const q of paper) {
      const r = same(picks[q.id] || [], q.answer);
      if (r) ok++;
      const m = by.get(q.moduleId) || { name: q.moduleName, ok: 0, n: 0 };
      m.n++; if (r) m.ok++; by.set(q.moduleId, m);
    }
    return { ok, n: paper.length, by: [...by.values()] };
  }, [paper, picks]);

  const answered = paper ? paper.filter((q) => (picks[q.id] || []).length).length : 0;
  const pill = (on: boolean): React.CSSProperties => ({
    padding: "7px 14px", borderRadius: 999, fontSize: 14.5, cursor: "pointer", whiteSpace: "nowrap", fontFamily: "inherit",
    border: "1px solid " + (on ? C.primary : "var(--line)"), background: on ? tint(C.primary, 12) : "var(--card2)", color: on ? C.primary : "var(--mut)", fontWeight: on ? 700 : 500,
  });

  return (
    <LearnChrome title="习题训练" subtitle="1000 道配套习题 · 10 个模块 · 练习模式即时看解析，测验模式交卷后统一批改（只做自测，不计入成绩）">
      {err && <div style={{ color: C.danger, marginBottom: 12 }}>{err}</div>}

      {!paper && (
        <Section title="选题">
          <div style={{ display: "grid", gap: 16 }}>
            <div>
              <div style={{ fontSize: 14, color: "var(--mut)", marginBottom: 8 }}>模块</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button style={pill(!mod)} onClick={() => setMod("")}>全部模块</button>
                {meta?.modules.map((m, i) => <button key={m.id} style={pill(mod === m.id)} onClick={() => setMod(m.id)}>{i + 1}. {m.name}</button>)}
              </div>
            </div>
            <div style={{ display: "flex", gap: 28, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 14, color: "var(--mut)", marginBottom: 8 }}>题量</div>
                <div style={{ display: "flex", gap: 8 }}>{[10, 20, 50].map((n) => <button key={n} style={pill(count === n)} onClick={() => setCount(n)}>{n} 题</button>)}</div>
              </div>
              <div>
                <div style={{ fontSize: 14, color: "var(--mut)", marginBottom: 8 }}>模式</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button style={pill(mode === "practice")} onClick={() => setMode("practice")}>练习：逐题看解析</button>
                  <button style={pill(mode === "test")} onClick={() => setMode("test")}>测验：交卷后批改</button>
                </div>
              </div>
            </div>
            <div><button style={{ ...btn("primary"), opacity: bank.length ? 1 : 0.5 }} disabled={!bank.length} onClick={start}>{bank.length ? "开始答题" : "题库加载中…"}</button></div>
          </div>
        </Section>
      )}

      {paper && (
        <div style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, position: "sticky", top: 0, zIndex: 2, background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, padding: "8px 14px" }}>
            <span style={{ color: "var(--mut)", fontSize: 15 }}>{mode === "practice" ? "练习模式" : "测验模式"} · 已作答 {answered}/{paper.length}</span>
            <span style={{ display: "flex", gap: 8 }}>
              {!done && mode === "test" && <button style={btn("primary")} onClick={() => setDone(true)}>交卷</button>}
              <button style={btn("ghost")} onClick={() => setPaper(null)}>重新选题</button>
            </span>
          </div>

          {done && result && (
            <Section title={`得分 ${Math.round((result.ok / result.n) * 100)} 分 · 答对 ${result.ok}/${result.n}`}>
              <div style={{ display: "grid", gap: 6 }}>
                {result.by.map((m) => (
                  <div key={m.name} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14.5 }}>
                    <span style={{ width: 210, flex: "none" }}>{m.name}</span>
                    <span style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--line)" }}><span style={{ display: "block", height: 8, borderRadius: 4, width: `${(m.ok / m.n) * 100}%`, background: m.ok / m.n >= 0.6 ? C.ok : C.warn }} /></span>
                    <span style={{ width: 60, textAlign: "right", color: "var(--mut)" }}>{m.ok}/{m.n}</span>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 10, fontSize: 14, color: "var(--mut)" }}>错题的解析已在下方展开。自测成绩不入库，刷新即清空。</div>
            </Section>
          )}

          {paper.map((q, qi) => {
            const pick = picks[q.id] || [];
            const reveal = done || checked[q.id];
            const right = same(pick, q.answer);
            return (
              <Section key={q.id} style={reveal ? { borderColor: right ? tint(C.ok, 45) : tint(C.danger, 45) } : undefined}>
                <div style={{ fontSize: 13.5, color: "var(--mut)", marginBottom: 6 }}>第 {qi + 1} 题 · {TYPE_NAME[q.type]} · {q.moduleName} · {q.difficulty}</div>
                <div style={{ fontSize: 16.5, fontWeight: 600, lineHeight: 1.7, marginBottom: 10 }}>{q.stem}</div>
                <div style={{ display: "grid", gap: 8 }}>
                  {q.options.map((o, i) => {
                    const on = pick.includes(i), isAns = q.answer.includes(i);
                    const col = reveal ? (isAns ? C.ok : on ? C.danger : "var(--line)") : on ? C.primary : "var(--line)";
                    return (
                      <button key={i} onClick={() => toggle(q, i)} style={{ textAlign: "left", display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 14px", borderRadius: 10, fontSize: 15.5, lineHeight: 1.6, fontFamily: "inherit", color: "var(--ink)", cursor: reveal ? "default" : "pointer", border: `1.5px solid ${col}`, background: reveal && isAns ? tint(C.ok, 8) : on ? tint(C.primary, 8) : "var(--card2)" }}>
                        <b style={{ width: 20, flex: "none" }}>{q.type === "judge" ? (i === 0 ? "✓" : "✗") : ABC[i]}</b><span>{o}</span>
                      </button>
                    );
                  })}
                </div>
                {mode === "practice" && !reveal && (
                  <button style={{ ...btn("ghost"), marginTop: 10, opacity: pick.length ? 1 : 0.5 }} disabled={!pick.length} onClick={() => setChecked((c) => ({ ...c, [q.id]: true }))}>提交本题</button>
                )}
                {reveal && (
                  <div style={{ marginTop: 10, padding: "10px 14px", borderRadius: 10, background: tint(right ? C.ok : C.danger, 7), fontSize: 15, lineHeight: 1.7 }}>
                    <b style={{ color: right ? C.ok : C.danger }}>{right ? "回答正确" : `回答错误，正确答案：${q.type === "judge" ? q.options[q.answer[0]] : q.answer.map((i) => ABC[i]).join("")}`}</b>
                    <div style={{ marginTop: 4 }}>{q.explanation}</div>
                  </div>
                )}
              </Section>
            );
          })}

          {mode === "practice" && paper.every((q) => checked[q.id]) && !done && (
            <div><button style={btn("primary")} onClick={() => setDone(true)}>查看本轮成绩</button></div>
          )}
        </div>
      )}
    </LearnChrome>
  );
}
