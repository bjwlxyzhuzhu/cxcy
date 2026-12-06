"use client";
// 课次页（22 次课共用两个模板）：
//   理论课 BOPPPS：B 导入 → O 目标 → P 前测 → P 参与 → P 后测 → S 总结，一页往下走，不跳页
//   上机课 PDCA：在 B/O/前测之后进入 P 计划 → D 执行 → C 检查 → A 处理 闯关，每轮完成锁定、下一轮新开
// 每一步完成都写进成长档案（课次作答 / PDCA 轮次），计分只认证据，画面反馈不计分。
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import LearnChrome from "../../learn/LearnChrome";
import { Section, C, lift, tint } from "@/components/ui/kit";
import { Btn, Tag, api, field } from "@/components/arena/ui";
import { EvidenceTest, DirectionPick } from "@/components/archive/shared";
import { EVIDENCE_TEST, SESSIONS, stageOf } from "@/lib/curriculum";
import { contentOf, quizOf, type SessionContent } from "@/lib/session-content";
import { extraOf, PROFILE_ITEMS, type AiUse } from "@/lib/session-extra";
import { resourcesOf, SMARTEDU_URL } from "@/lib/resources";
import { ideologyOf } from "@/lib/ideology";
import { FDE_PROJECTS } from "@/lib/fde-projects";
type Answer = { session_no: number; item_key: string; answer: Record<string, unknown>; score: number | null };
type Round = { id: string; round_no: number; phase: string; plan: string; do_note: string; check_result: string | null; check_basis: string; act_note: string };
type Judge = { round: string; items: { role: string; label: string; icon: string; q: string }[]; source: string; note?: string };
type Peer = { projects: { id: string; name: string; work: { id: string; title: string; version: string; url: string } | null }[]; mine: { project_id: string; question: string; basis: string }[]; toUs: { question: string; basis: string; tried?: boolean; highlight?: string }[] };
type Pdca = { project: { id: string; name: string } | null; rounds: Round[]; max: number; judges: Judge[]; peer: Peer | null };
const RESULT: Record<string, { label: string; color: string }> = { achieved: { label: "达成 / 证实", color: lift("#15803D") }, not_achieved: { label: "未达成 / 证伪", color: lift("#B91C1C") }, insufficient: { label: "证据不足", color: lift("#B45309") } };

export default function SessionPage() {
  const no = Number(useParams<{ no: string }>().no);
  const s = SESSIONS.find((x) => x.no === no);
  const ct = contentOf(no);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [tests, setTests] = useState<{ pre: { score: number } | null; post: { score: number } | null }>({ pre: null, post: null });
  const [err, setErr] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [phase, setPhase] = useState<"pre" | "in" | "post">("in");
  const [step, setStep] = useState<string | null>(null);
  // 从“今天”页的“今天的思考”跳过来：直接打开“总结”这一段并滚到思考卡
  useEffect(() => { if (window.location.hash === "#ideology") { setPhase("in"); setStep("s"); setTimeout(() => document.getElementById("ideology")?.scrollIntoView({ behavior: "smooth" }), 400); } }, []);
  const load = useCallback(async () => {
    try {
      const [a, ar] = await Promise.all([api<{ items: Answer[] }>(`/api/me/answer?session=${no}`), api<{ tests: typeof tests }>("/api/me/archive")]);
      setAnswers(a.items); setTests(ar.tests); setErr("");
    } catch (e) { setErr((e as Error).message); }
    finally { setLoaded(true); }
  }, [no]);
  useEffect(() => { load(); }, [load]);
  if (!s || !ct) return <LearnChrome title="课次不存在"><Section><Link href="/course">回到课程 →</Link></Section></LearnChrome>;
  const st = stageOf(s.stage)!;
  const ex = extraOf(no);
  const res = resourcesOf(no);
  const got = (k: string) => answers.find((a) => a.item_key === k);
  // 课中：按 BOPPPS 拆成几步，一次只显示一步；已完成的打勾
  const parts: { k: string; label: string; done: boolean; node: React.ReactNode }[] = [
    { k: "b", label: "导入", done: !!got("hook"), node: (
      <Block n="B" title="导入" color={st.color}>
        <div style={{ fontSize: 16, lineHeight: 1.7, padding: "12px 16px", borderRadius: 12, background: "var(--card2)", marginBottom: 12 }}>{ct.hook.scene}</div>
        <Choice no={no} ct={ct} picked={got("hook")?.answer.pick as number | undefined} onSaved={load} />
      </Block>) },
  ];
  if (s.test === "pre") parts.push({ k: "pre", label: "前测", done: !!tests.pre, node: <Block n="P" title="前测 · 证据意识（记下你的起点）" color={st.color}><EvidenceTest sessionNo={no} kind="pre" done={tests.pre} onDone={load} /></Block> });
  if (quizOf(no).length > 0) parts.push({ k: "qpre", label: "前测", done: !!got("quiz_pre"), node: <Block n="P" title="前测" color={st.color}><Quiz no={no} kind="pre" done={got("quiz_pre")} onSaved={load} /></Block> });
  parts.push({ k: "p", label: s.type === "lab" ? "PDCA 闯关" : ct.pdca ? "路演 · 质询 · 改进" : "课堂任务", done: ct.tasks.length > 0 && ct.tasks.every((t) => got(`task:${t.key}`)), node: (
    <>
      <Block n="P" title={s.type === "lab" ? "参与 · PDCA 闯关" : ct.pdca ? "参与 · 闪电路演、质询与改进" : "参与 · 课堂任务"} color={st.color}>
        {no === 5 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>本学期 8 个 FDE 真实项目需求单（8 个小组各领一个；队长到“我的项目”领取）</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,240px),1fr))", gap: 8 }}>
              {FDE_PROJECTS.map((p) => <div key={p.key} style={{ padding: 10, borderRadius: 12, background: "var(--card2)", border: "1px solid var(--line)", fontSize: 14.5, lineHeight: 1.65 }}><b style={{ fontSize: 15.5 }}>{p.name}</b><div>需求方：{p.client}</div><div>场景：{p.scene}</div><div style={{ color: "var(--mut)" }}>思政：{p.ideology}</div></div>)}
            </div>
            <Link href="/studio" style={{ display: "inline-block", marginTop: 8, fontWeight: 700, color: "var(--cyan)" }}>去“我的项目”领取 →</Link>
          </div>
        )}
        {no === 2 && <div style={{ marginBottom: 12 }}><DirectionPick key={JSON.stringify(got("direction")?.answer || {})} saved={got("direction")?.answer as never} onSaved={load} /></div>}
        {ct.tasks.map((t) => <TaskBox key={t.key} no={no} t={t} saved={got(`task:${t.key}`)?.answer.text as string | undefined} onSaved={load} />)}
        {ct.pdca && <PdcaBoard no={no} ct={ct} color={st.color} />}
        {!ct.tasks.length && !ct.pdca && <div style={{ fontSize: 15, color: "var(--mut)" }}>本次以讲授与讨论为主。</div>}
        {s.link && <div style={{ marginTop: 12 }}><Link href={s.link.href} style={{ fontSize: 15, fontWeight: 700, color: "var(--cyan)" }}>本次用到：{s.link.label} →</Link></div>}
      </Block>
      <AssistPanel no={no} />
    </>) });
  if (quizOf(no).length > 0) parts.push({ k: "qpost", label: "后测", done: !!got("quiz_post"), node: <Block n="P" title="后测（同样的题，看看变化）" color={st.color}>{got("quiz_pre") ? <Quiz no={no} kind="post" done={got("quiz_post")} pre={got("quiz_pre")} onSaved={load} /> : <div style={{ fontSize: 15, color: "var(--mut)" }}>先完成前测。</div>}</Block> });
  if (s.test === "post") parts.push({ k: "post", label: "后测", done: !!tests.post, node: <Block n="P" title="后测 · 证据意识（和第 1 次课对比）" color={st.color}><EvidenceTest sessionNo={no} kind="post" done={tests.post} onDone={load} />{tests.pre && tests.post && <div style={{ marginTop: 8, fontSize: 16, fontWeight: 700, color: "var(--cyan)" }}>第 1 次课 {tests.pre.score} 分 → 今天 {tests.post.score} 分</div>}</Block> });
  parts.push({ k: "s", label: "总结", done: !!got("reflect"), node: (
    <Block n="S" title="总结" color={st.color}>
      <IdeologyCard no={no} saved={got("ideology")?.answer.text as string | undefined} onSaved={load} />
      <Reflect no={no} saved={got("reflect")?.answer.text as string | undefined} onSaved={load} />
      <AiDeclare no={no} saved={got("ai_declare")?.answer as { uses: string[]; judged: string } | undefined} onSaved={load} />
    </Block>) });
  const firstTodo = parts.find((p) => !p.done)?.k || parts[0].k;
  const curK = step && parts.some((p) => p.k === step) ? step : loaded ? firstTodo : parts[0].k;
  const curI = parts.findIndex((p) => p.k === curK);
  const prev = SESSIONS.find((x) => x.no === no - 1), next = SESSIONS.find((x) => x.no === no + 1);
  return (
    <LearnChrome title={`第 ${no} 次课`} subtitle={`生命线第 ${st.no} 阶段「${st.label}」 · ${s.type === "lab" ? "上机 · PDCA 闯关" : "理论 · BOPPPS"}${s.open ? " · 公开课" : ""}`}>
      {err && <Section>{/未登录/.test(err) ? "请先登录。" : err}</Section>}
      <div style={{ display: "grid", gap: 18, maxWidth: 1080 }}>
        {/* 课头：标题、核心观点、本次目标；三个阶段切换 */}
        <section className="glass cs-hero">
          <div className="cs-k">{s.open ? "公开课 · " : ""}第 {no} / 22 次</div>
          <h2 className="cs-h">{s.title}</h2>
          <div className="cs-core">{ct.core}</div>
          <ol className="cs-goals">{ct.goals.map((g) => <li key={g}>{g}</li>)}</ol>
          <div className="cs-row">
            <div className="cs-seg" role="tablist">
              {([["pre", "课前"], ["in", "课中"], ["post", "课后"]] as const).filter(([k]) => k === "in" || ex).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={phase === k} className={phase === k ? "on" : ""} onClick={() => setPhase(k)}>{l}</button>
              ))}
            </div>
            <span style={{ marginLeft: "auto", display: "flex", gap: 8, flexWrap: "wrap" }}>
              {prev && <Link className="cs-link" href={`/course/${prev.no}`}>← 第 {prev.no} 次</Link>}
              <Link className="cs-link" href="/course">课程总览</Link>
              {next && <Link className="cs-link" href={`/course/${next.no}`}>第 {next.no} 次 →</Link>}
            </span>
          </div>
        </section>
        {ct.timeline && (
          <details className="glass cs-fold"><summary>公开课 {ct.timeline[ct.timeline.length - 1].at.split("–")[1]?.replace("′", "")} 分钟流程 · 师生机三元协同</summary><Timeline ct={ct} /></details>
        )}
        {phase === "pre" && ex && (
          <Block n="前" title="课前" color={st.color}>
            <div style={{ fontSize: 16, lineHeight: 1.7, marginBottom: 10 }}>{ex.pre}</div>
            {(res.length > 0 || SMARTEDU_URL) && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
                {res.map((r) => <a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer" className="cs-link">{r.title} ↗</a>)}
                {!res.length && SMARTEDU_URL && <a href={SMARTEDU_URL} target="_blank" rel="noopener noreferrer" className="cs-link">国家高等教育智慧教育平台 · 课程资源 ↗</a>}
              </div>
            )}
            {no === 1 && <Profile saved={got("profile")?.answer as Record<string, number> | undefined} onSaved={load} />}
            <TaskBox no={no} t={{ key: "", prompt: "我的课前完成情况（做了什么、遇到什么问题）", placeholder: "如：已完成 2 次访谈；不确定怎样追问才不诱导" }} itemKey="pre_task" saved={got("pre_task")?.answer.text as string | undefined} onSaved={load} />
          </Block>
        )}
        {phase === "in" && (
          <>
            <div className="cs-steps">
              {parts.map((p, i) => (
                <button key={p.k} type="button" onClick={() => setStep(p.k)} className={(p.k === curK ? "on " : "") + (p.done ? "ok" : "")}>
                  <b>{p.done ? "✓" : i + 1}</b>{p.label}
                </button>
              ))}
            </div>
            {parts[curI]?.node}
            <div style={{ display: "flex", gap: 10 }}>
              {curI > 0 && <button type="button" className="cs-link" onClick={() => setStep(parts[curI - 1].k)}>← {parts[curI - 1].label}</button>}
              {curI < parts.length - 1 && <button type="button" className="cs-next" onClick={() => setStep(parts[curI + 1].k)}>下一步：{parts[curI + 1].label} →</button>}
            </div>
          </>
        )}
        {phase === "post" && ex && (
          <>
            <Block n="后" title="课后" color={st.color}>
              <div style={{ fontSize: 16, lineHeight: 1.7, marginBottom: 10 }}>{ex.post}</div>
              <TaskBox no={no} t={{ key: "", prompt: "我的课后完成情况", placeholder: "写清做了什么、结果如何；需要提交作品的到成长档案提交" }} itemKey="post_task" saved={got("post_task")?.answer.text as string | undefined} onSaved={load} />
              <Feedback stamp={answers.length} />
            </Block>
            <AiNotes uses={ex.ai} />
          </>
        )}
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .cs-hero{border-radius:24px;padding:30px 36px}
        .cs-k{font-size:14px;color:var(--cyan);letter-spacing:.1em;font-weight:700}
        .cs-h{font-size:32px;margin:8px 0 10px;line-height:1.3;color:var(--ink)}
        .cs-core{font-size:17px;font-weight:700;padding:10px 16px;border-radius:14px;background:linear-gradient(90deg,rgba(8,145,178,.12),rgba(79,107,237,.06));border-left:4px solid #0891B2}
        .cs-goals{margin:14px 0 0;padding-left:22px;color:var(--mut);font-size:15.5px;line-height:1.8}
        .cs-row{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:20px;padding-top:16px;border-top:1px solid var(--line)}
        .cs-seg{display:inline-flex;gap:4px;padding:5px;border-radius:16px;background:var(--card2);border:1px solid var(--line)}
        .cs-seg button{height:42px;padding:0 22px;border-radius:12px;border:0;background:none;color:var(--mut);font:inherit;font-size:15.5px;font-weight:700;cursor:pointer}
        .cs-seg button.on{background:var(--pill);color:#fff;box-shadow:0 6px 18px rgba(0,0,0,.3)}
        .cs-link{display:inline-flex;align-items:center;height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--line);background:var(--glass2);color:var(--ink);font:inherit;font-size:14.5px;font-weight:600;text-decoration:none;cursor:pointer}
        .cs-link:hover{border-color:var(--cyan)}
        .cs-next{display:inline-flex;align-items:center;height:48px;padding:0 22px;border-radius:14px;border:0;background:var(--pill);color:#fff;font:inherit;font-size:15.5px;font-weight:700;cursor:pointer;margin-left:auto;box-shadow:0 10px 28px rgba(0,0,0,.3)}
        .cs-fold{border-radius:20px;padding:16px 22px}
        .cs-fold summary{cursor:pointer;font-weight:700;font-size:15.5px}
        .cs-fold section{background:none!important;border:0!important;box-shadow:none!important;padding:12px 0 0!important}
        .cs-steps{display:flex;gap:8px;flex-wrap:wrap}
        .cs-steps button{display:inline-flex;align-items:center;gap:10px;height:48px;padding:0 18px 0 8px;border-radius:999px;border:1px solid var(--line);background:var(--glass);color:#4A5670;font:inherit;font-size:15px;font-weight:600;cursor:pointer;-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px)}
        .cs-steps button b{width:32px;height:32px;border-radius:50%;display:grid;place-items:center;background:#fff;border:2px solid var(--line);font-family:Consolas,monospace;font-size:14px}
        .cs-steps button.ok{color:var(--ink)}.cs-steps button.ok b{background:#4F6BED;border-color:#4F6BED;color:#fff}
        .cs-steps button.on{color:#fff;background:var(--pill);border-color:transparent}
        .cs-steps button.on b{border-color:#fff;color:#2F5FD0}
      ` }} />
    </LearnChrome>
  );
}

function Block({ n, title, color, children }: { n: string; title: string; color: string; children: React.ReactNode }) {
  return (
    <Section title={<span><span style={{ display: "inline-grid", placeItems: "center", width: 32, height: 32, borderRadius: 8, background: color, color: "#fff", marginRight: 10, fontSize: 16 }}>{n}</span>{title}</span>}>
      {children}
    </Section>
  );
}

function Timeline({ ct }: { ct: SessionContent }) {
  const last = ct.timeline![ct.timeline!.length - 1].at.split("–")[1]?.replace("′", "") || "";
  return (
    <Section title={`公开课 ${last} 分钟流程 · 师生机三元协同`}>
      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "grid", gap: 6, minWidth: 820 }}>
          <div style={{ display: "grid", gridTemplateColumns: "64px 150px 1fr 1fr 1fr 1fr", gap: 8, fontSize: 13.5, color: "var(--mut)", padding: "0 8px" }}><span>时间</span><span>环节</span><span>👩‍🏫 教师（主导）</span><span>🧑‍🎓 学生（主体）</span><span>🤖 平台（辅助）</span><span>🏭 产业导师</span></div>
          {ct.timeline!.map((t) => (
            <div key={t.at} style={{ display: "grid", gridTemplateColumns: "64px 150px 1fr 1fr 1fr 1fr", gap: 8, fontSize: 14, padding: "6px 8px", borderRadius: 8, background: "var(--card2)", alignItems: "center", lineHeight: 1.55 }}>
              <b style={{ color: lift(C.orange) }}>{t.at}</b><b>{t.step}</b><span>{t.teacher}</span><span>{t.student}</span><span>{t.machine || "—"}</span><span>{t.mentor || "—"}</span>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

function Choice({ no, ct, picked, onSaved }: { no: number; ct: SessionContent; picked?: number; onSaved: () => void }) {
  const [msg, setMsg] = useState("");
  const pick = async (k: number) => { try { await api("/api/me/answer", { body: { session_no: no, item_key: "hook", answer: { pick: k } } }); onSaved(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div>
      <div style={{ fontSize: 16.5, fontWeight: 700, marginBottom: 8 }}>{ct.hook.q}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 8 }}>
        {ct.hook.options.map((o, k) => (
          <button key={k} onClick={() => pick(k)} style={{ textAlign: "left", fontSize: 15.5, padding: "12px 14px", borderRadius: 12, cursor: "pointer", fontFamily: "inherit", border: `2px solid ${picked === k ? C.primary : "var(--line)"}`, background: picked === k ? tint(C.primary, 18) : "var(--card2)", color: "var(--ink)" }}>
            <b style={{ color: lift(C.primary), marginRight: 8 }}>{"ABCDEF"[k]}</b>{o}
          </button>
        ))}
      </div>
      {picked !== undefined && <div style={{ fontSize: 14.5, color: lift(C.ok), marginTop: 8 }}>✓ 已选择（可以改选）。带着这个问题往下学。</div>}
      {msg && <div style={{ color: lift(C.danger), fontSize: 14.5 }}>{msg}</div>}
    </div>
  );
}

function Quiz({ no, kind, done, pre, onSaved }: { no: number; kind: "pre" | "post"; done?: Answer; pre?: Answer; onSaved: () => void }) {
  const idx = quizOf(no);
  const [picks, setPicks] = useState<(number | null)[]>(idx.map(() => null));
  const [msg, setMsg] = useState("");
  if (done) return <div style={{ fontSize: 16, fontWeight: 700, color: lift(C.ok) }}>✓ 已完成：{done.score} 分{kind === "post" && pre ? `（前测 ${pre.score} 分 → 后测 ${done.score} 分）` : ""}</div>;
  const submit = async () => {
    if (picks.some((p) => p === null)) { setMsg("还有题目没选"); return; }
    try { await api("/api/me/answer", { body: { session_no: no, item_key: kind === "pre" ? "quiz_pre" : "quiz_post", answer: picks } }); setMsg("✓ 已提交"); onSaved(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div>
      {idx.map((qi, i) => { const t = EVIDENCE_TEST[qi]; return (
        <div key={qi} style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 6 }}>{i + 1}. {t.q}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {t.options.map((o, k) => <button key={k} onClick={() => setPicks(picks.map((p, j) => (j === i ? k : p)))} style={{ fontSize: 15, padding: "8px 12px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit", border: `1.5px solid ${picks[i] === k ? C.primary : "var(--line-strong)"}`, background: picks[i] === k ? tint(C.primary, 18) : "var(--card2)", color: "var(--ink)" }}><b style={{ marginRight: 6 }}>{"ABCD"[k]}</b>{o}</button>)}
          </div>
        </div>); })}
      <Btn onClick={submit}>提交（提交后不能改）</Btn>{msg && <span role="status" style={{ color: lift(msg.startsWith("✓") ? C.ok : C.danger), fontSize: 14.5, fontWeight: 700, marginLeft: 10 }}>{msg}</span>}
    </div>
  );
}

function TaskBox({ no, t, saved, onSaved, itemKey }: { no: number; t: { key: string; prompt: string; placeholder: string }; saved?: string; onSaved: () => void; itemKey?: string }) {
  const [v, setV] = useState(saved || "");
  const [msg, setMsg] = useState("");
  useEffect(() => { setV(saved || ""); }, [saved]);
  const save = async () => { setMsg(""); try { await api("/api/me/answer", { body: { session_no: no, item_key: itemKey || `task:${t.key}`, answer: { text: v } } }); setMsg("已保存"); onSaved(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 6 }}>✏️ {t.prompt}</div>
      <textarea style={{ ...field, minHeight: 80 }} value={v} onChange={(e) => setV(e.target.value)} placeholder={t.placeholder} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}><Btn small onClick={save}>{saved ? "更新" : "保存"}</Btn>{msg && <span style={{ fontSize: 14.5, color: msg === "已保存" ? C.ok : C.danger }}>{msg}</span>}</div>
    </div>
  );
}

function Reflect({ no, saved, onSaved }: { no: number; saved?: string; onSaved: () => void }) {
  const [v, setV] = useState(saved || "");
  const [msg, setMsg] = useState("");
  useEffect(() => { setV(saved || ""); }, [saved]);
  const save = async () => { setMsg(""); try { await api("/api/me/answer", { body: { session_no: no, item_key: "reflect", answer: { text: v } } }); setMsg("已保存"); onSaved(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <input style={{ ...field, flex: "1 1 320px" }} value={v} onChange={(e) => setV(e.target.value)} placeholder="一句话反思：今天我改变了哪个想法？" />
      <Btn onClick={save}>{saved ? "更新反思" : "提交反思"}</Btn>
      {msg && <span style={{ fontSize: 14.5, alignSelf: "center", color: msg === "已保存" ? C.ok : C.danger }}>{msg}</span>}
    </div>
  );
}
// ───────────── 上机课：PDCA 闯关 ─────────────
const PH = ["p", "d", "c", "a"] as const;
const PH_COLOR = { p: "#1D4ED8", d: "#2F5FD0", c: "#B45309", a: "#15803D" };

function PdcaBoard({ no, ct, color }: { no: number; ct: SessionContent; color: string }) {
  const spec = ct.pdca!;
  const [d, setD] = useState<Pdca | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { setD(await api<Pdca>(`/api/me/pdca?session=${no}`)); } catch (e) { setMsg((e as Error).message); } }, [no]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]); // 队友推进时自动刷新
  const open = d?.rounds.find((r) => r.phase !== "done");
  const post = async (body: Record<string, unknown>) => {
    setBusy(true); setMsg("");
    try { await api("/api/me/pdca", { body: { session_no: no, ...body } }); await load(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  if (!d) return <div>加载中…</div>;
  const phase = open ? open.phase : "p";
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ fontSize: 15, color: "var(--mut)" }}>{d.project ? `团队项目「${d.project.name}」：队友都能推进同一轮，每 15 秒自动同步。` : "你还没有加入项目，本次闯关记在个人名下。"}每轮走完 P → D → C → A 后锁定，下一轮新开，旧版本保留。</div>
      {/* 4 步进度条 */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 6 }}>
        {PH.map((p) => {
          const idx = PH.indexOf(p), cur = PH.indexOf(phase as typeof PH[number]);
          const on = open ? idx === cur : false, passed = open ? idx < cur : false;
          return <div key={p} style={{ textAlign: "center", padding: "10px 4px", borderRadius: 10, fontWeight: 800, fontSize: 15, color: on || passed ? "#fff" : lift(PH_COLOR[p]), background: passed ? PH_COLOR[p] : on ? PH_COLOR[p] : "var(--card2)", border: `2px solid ${PH_COLOR[p]}`, boxShadow: on ? `0 0 0 4px ${PH_COLOR[p]}33` : "none" }}>{passed ? "✓ " : ""}{p.toUpperCase()} · {spec[p].title.split(/[：·]/)[0].trim()}</div>;
        })}
      </div>
      {spec.peer && d.peer && <PeerBox no={no} peer={d.peer} chips={spec.p.chips} onSaved={load} />}
      {/* 已完成的轮次（版本链） */}
      {d.rounds.filter((r) => r.phase === "done").map((r) => <RoundCard key={r.id} r={r} spec={spec} judge={d.judges.find((j) => j.round === r.id)} />)}
      {/* 当前轮 */}
      {!open && d.rounds.length < spec.rounds && (
        <StepInput key={`p${d.rounds.length}`} title={`第 ${d.rounds.length + 1} 轮 · P ${spec.p.title}`} prompt={spec.p.prompt} chips={spec.p.chips} color={PH_COLOR.p} busy={busy} onSubmit={(text) => post({ action: "plan", text })} />
      )}
      {!open && d.rounds.length >= spec.rounds && (
        <div style={{ padding: 14, borderRadius: 12, background: "color-mix(in srgb, #15803D 16%, transparent)", border: "1px solid #15803D55", fontSize: 16 }}>
          🎉 本次 {spec.rounds} 轮闯关已完成。{d.rounds.length < 6 && <button onClick={() => post({ action: "plan", text: "（加练）继续改进上一轮的问题" })} style={{ marginLeft: 8, color: lift(color), background: "none", border: "none", cursor: "pointer", fontSize: 15, fontWeight: 700, fontFamily: "inherit" }}>再开一轮加练 →</button>}
          {no >= 13 && <Link href="/me/archive#works" style={{ marginLeft: 12, fontWeight: 700, color: lift(C.accent) }}>到成长档案提交作品新版本 →</Link>}
        </div>
      )}
      {open && (
        <div style={{ display: "grid", gap: 10, padding: 14, borderRadius: 12, border: `2px solid ${PH_COLOR[phase as "p"]}55` }}>
          <div style={{ fontSize: 16, fontWeight: 800 }}>第 {open.round_no} 轮</div>
          <div style={{ fontSize: 15 }}><Tag color={PH_COLOR.p}>P 计划</Tag> {open.plan}</div>
          {phase === "d" && (
            <>
              {spec.judge && <JudgePanel no={no} roundId={open.id} judge={d.judges.find((j) => j.round === open.id)} onDone={load} />}
              <StepInput title={`D ${spec.d.title}`} prompt={spec.d.prompt} color={PH_COLOR.d} busy={busy} onSubmit={(text) => post({ action: "do", id: open.id, text })} />
            </>
          )}
          {(phase === "c" || phase === "a") && <div style={{ fontSize: 15 }}><Tag color={PH_COLOR.d}>D 执行</Tag> {open.do_note}</div>}
          {(phase === "c" || phase === "a") && spec.judge && d.judges.find((j) => j.round === open.id) && <JudgeList judge={d.judges.find((j) => j.round === open.id)!} />}
          {phase === "c" && <CheckInput title={`C ${spec.c.title}`} prompt={spec.c.prompt} busy={busy} onSubmit={(result, basis) => post({ action: "check", id: open.id, result, basis })} />}
          {phase === "a" && (
            <>
              <div style={{ fontSize: 15 }}><Tag color={PH_COLOR.c}>C 检查</Tag> <b style={{ color: lift(RESULT[open.check_result || "insufficient"].color) }}>{RESULT[open.check_result || "insufficient"].label}</b> · 依据：{open.check_basis}</div>
              <StepInput title={`A ${spec.a.title}`} prompt={spec.a.prompt} color={PH_COLOR.a} busy={busy} onSubmit={(text) => post({ action: "act", id: open.id, text })} />
            </>
          )}
        </div>
      )}
      {msg && <div style={{ color: lift(C.danger), fontSize: 15 }}>{msg}</div>}
    </div>
  );
}

function StepInput({ title, prompt, chips, color, busy, onSubmit }: { title: string; prompt: string; chips?: string[]; color: string; busy: boolean; onSubmit: (t: string) => void }) {
  const [v, setV] = useState("");
  return (
    <div style={{ padding: 12, borderRadius: 10, background: `${color}0A`, border: `1px solid ${color}44` }}>
      <div style={{ fontSize: 16, fontWeight: 800, color: lift(color) }}>{title}</div>
      <div style={{ fontSize: 15, color: "var(--mut)", margin: "4px 0 8px" }}>{prompt}</div>
      {chips && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>{chips.map((c) => <button key={c} onClick={() => setV(v ? `${v}、${c}` : c)} style={{ fontSize: 14.5, padding: "5px 12px", borderRadius: 999, border: `1px solid ${color}66`, background: "var(--card)", color: lift(color), cursor: "pointer", fontFamily: "inherit" }}>＋ {c}</button>)}</div>}
      <textarea style={{ ...field, minHeight: 70 }} value={v} onChange={(e) => setV(e.target.value)} />
      <div style={{ marginTop: 8 }}><Btn color={color} disabled={busy} onClick={() => onSubmit(v)}>完成这一步 →</Btn></div>
    </div>
  );
}

function CheckInput({ title, prompt, busy, onSubmit }: { title: string; prompt: string; busy: boolean; onSubmit: (r: string, b: string) => void }) {
  const [r, setR] = useState(""); const [b, setB] = useState("");
  return (
    <div style={{ padding: 12, borderRadius: 10, background: "#B4530910", border: "1px solid #B4530944" }}>
      <div style={{ fontSize: 16, fontWeight: 800, color: lift("#B45309") }}>{title}</div>
      <div style={{ fontSize: 15, color: "var(--mut)", margin: "4px 0 8px" }}>{prompt}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        {Object.entries(RESULT).map(([k, v]) => <button key={k} onClick={() => setR(k)} style={{ fontSize: 15, padding: "8px 14px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit", fontWeight: 700, border: `2px solid ${v.color}`, background: r === k ? v.color : "var(--card2)", color: r === k ? "#fff" : lift(v.color) }}>{v.label}</button>)}
      </div>
      <textarea style={{ ...field, minHeight: 70 }} value={b} onChange={(e) => setB(e.target.value)} placeholder="依据：用户原话、使用数据、测试结果……（没有证据就选“证据不足”）" />
      <div style={{ marginTop: 8 }}><Btn color="#B45309" disabled={busy} onClick={() => onSubmit(r, b)}>完成检查 →</Btn></div>
    </div>
  );
}

function JudgeList({ judge }: { judge: Judge }) {
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <div style={{ fontSize: 14.5, color: "var(--mut)" }}>⚖️ AI 评委团质询（{judge.source === "ai" ? "模型生成" : "题库"}{judge.note ? `，${judge.note}` : ""}；只提问，不打分）</div>
      {judge.items.map((q) => (
        <div key={q.role} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 12px", borderRadius: 12, background: "var(--card2)", border: "1px solid var(--line)" }}>
          <span style={{ fontSize: 22 }}>{q.icon}</span>
          <div><b style={{ fontSize: 14.5 }}>{q.label}</b><div style={{ fontSize: 15.5, lineHeight: 1.6 }}>{q.q}</div></div>
        </div>
      ))}
    </div>
  );
}

function JudgePanel({ no, roundId, judge, onDone }: { no: number; roundId: string; judge?: Judge; onDone: () => void }) {
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  if (judge) return <JudgeList judge={judge} />;
  const ask = async () => { setBusy(true); setMsg(""); try { await api("/api/me/judge", { body: { session_no: no, round_id: roundId } }); onDone(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); } };
  return (
    <div style={{ padding: 12, borderRadius: 10, border: "1px dashed #2F5FD0", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <span style={{ fontSize: 15.5 }}>⚖️ 请评委团（投资人、比赛评委、产业导师、用户代表、政策专家）来质询你们这一轮的计划。</span>
      <Btn color="#2F5FD0" disabled={busy} onClick={ask}>{busy ? "评委团思考中…" : "请评委团质询"}</Btn>
      {msg && <span style={{ color: lift(C.danger), fontSize: 14.5 }}>{msg}</span>}
    </div>
  );
}

function RoundCard({ r, spec, judge }: { r: Round; spec: NonNullable<SessionContent["pdca"]>; judge?: Judge }) {
  const [open, setOpen] = useState(false);
  const res = RESULT[r.check_result || "insufficient"];
  return (
    <div style={{ borderRadius: 12, border: "1px solid var(--line)", padding: 12, background: "var(--card2)" }}>
      <button onClick={() => setOpen(!open)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", width: "100%" }}>
        <b style={{ fontSize: 16 }}>🔒 第 {r.round_no} 轮（已完成）</b><Tag color={res.color}>{res.label}</Tag>
        <span style={{ fontSize: 14.5, color: "var(--mut)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.plan}</span>
        <span style={{ fontSize: 14, color: lift(C.accent) }}>{open ? "收起" : "展开"}</span>
      </button>
      {open && (
        <div style={{ display: "grid", gap: 6, marginTop: 8, fontSize: 15, lineHeight: 1.6 }}>
          <div><Tag color={PH_COLOR.p}>P {spec.p.title}</Tag> {r.plan}</div>
          <div><Tag color={PH_COLOR.d}>D {spec.d.title}</Tag> {r.do_note}</div>
          {judge && <JudgeList judge={judge} />}
          <div><Tag color={PH_COLOR.c}>C {spec.c.title}</Tag> {r.check_basis}</div>
          <div><Tag color={PH_COLOR.a}>A {spec.a.title}</Tag> {r.act_note}</div>
        </div>
      )}
    </div>
  );
}

/** 公开课：台下给同伴作品挑问题；本队看到同伴挑给我们的问题（匿名） */
function PeerBox({ no, peer, chips, onSaved }: { no: number; peer: Peer; chips: string[]; onSaved: () => void }) {
  const [pid, setPid] = useState(""); const [q, setQ] = useState(""); const [basis, setBasis] = useState(chips[0] || "");
  const [tried, setTried] = useState(false); const [hl, setHl] = useState(""); const [rating, setRating] = useState(0);
  const work = peer.projects.find((p) => p.id === pid)?.work;
  const [msg, setMsg] = useState("");
  const asked = useMemo(() => new Set(peer.mine.map((m) => m.project_id)), [peer.mine]);
  const send = async () => {
    setMsg("");
    try {
      // 作品有链接：走作品点评（有效点评获得贡献值，同时记入本课次同伴提问）；没有作品：只记同伴提问
      if (work) {
        const r = await api<{ valid: boolean; points: { given: number }; hint: string }>("/api/works", { body: { action: "review", work_id: work.id, session_no: no, tried, rating, basis, question: q, highlight: hl } });
        setMsg(r.valid ? `已提交${r.points.given ? `，贡献值 +${r.points.given}` : ""}` : `已提交。${r.hint}`);
      } else { await api("/api/me/answer", { body: { session_no: no, item_key: `peer:${pid}`, answer: { question: q, basis, tried, highlight: hl } } }); setMsg("已提交"); }
      setQ(""); setHl(""); setTried(false); setRating(0); onSaved();
    } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,340px),1fr))", gap: 12 }}>
      <div style={{ padding: 12, borderRadius: 12, border: "1px solid #1D4ED844", background: "#1D4ED808" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: lift("#1D4ED8"), marginBottom: 6 }}>🙋 给同伴作品挑一个问题</div>
        <select style={field} value={pid} onChange={(e) => setPid(e.target.value)}>
          <option value="">选择正在演示的作品…</option>
          {peer.projects.map((p) => <option key={p.id} value={p.id}>{asked.has(p.id) ? "✓ " : ""}{p.name}</option>)}
        </select>
        {pid && (work
          ? <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: "8px 0" }}>
              <a href={work.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 14.5, fontWeight: 700, color: "#0891B2" }}>打开「{work.title} {work.version}」试用 ↗</a>
              <label style={{ fontSize: 14.5, display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={tried} onChange={(e) => setTried(e.target.checked)} />我亲手试用过</label>
              <span style={{ fontSize: 14.5 }}>有用程度 {[1, 2, 3, 4, 5].map((k) => <button key={k} onClick={() => setRating(k)} aria-label={`${k} 分`} style={{ fontSize: 17, background: "none", border: "none", cursor: "pointer", color: k <= rating ? "#FACC15" : "var(--mut)", padding: 0 }}>★</button>)}</span>
            </div>
          : <div style={{ fontSize: 14, color: "var(--mut)", margin: "8px 0" }}>这个项目还没有提交可访问的作品链接，先看现场演示。</div>)}
        <input style={{ ...field, marginBottom: 6 }} value={hl} onChange={(e) => setHl(e.target.value)} placeholder="最打动我的一点（可选）：如“上传缺陷照片 3 秒就给出判断”" />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "8px 0" }}>{chips.map((c) => <button key={c} onClick={() => setBasis(c)} style={{ fontSize: 14, padding: "4px 10px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: "1px solid #1D4ED866", background: basis === c ? "#1D4ED8" : "var(--card2)", color: basis === c ? "#fff" : lift("#1D4ED8") }}>{c}</button>)}</div>
        <input style={field} value={q} onChange={(e) => setQ(e.target.value)} placeholder="你的问题：如“真实用户用了几次？有记录吗？”" />
        <div style={{ marginTop: 8, display: "flex", gap: 10, alignItems: "center" }}><Btn small color="#1D4ED8" disabled={!pid} onClick={send}>{asked.has(pid) ? "再提一个问题" : "提交问题"}</Btn>{asked.has(pid) && !msg && <span style={{ fontSize: 14, color: "var(--mut)" }}>你已向这组提过问题；再次提交会更新你的提问</span>}{msg && <span style={{ fontSize: 14.5, color: msg.startsWith("已提交") ? lift(C.ok) : lift(C.danger) }}>{msg}</span>}</div>
      </div>
      <div style={{ padding: 12, borderRadius: 12, border: "1px solid var(--line)" }}>
        <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 6 }}>📥 同伴挑给我们的问题（{peer.toUs.length}）</div>
        {!peer.toUs.length && <div style={{ fontSize: 15, color: "var(--mut)" }}>还没有。演示后同伴的问题会出现在这里（匿名）。</div>}
        <div style={{ display: "grid", gap: 6, maxHeight: 240, overflowY: "auto" }}>
          {peer.toUs.map((x, i) => <div key={i} style={{ fontSize: 15, padding: "6px 10px", borderRadius: 8, background: "var(--card2)" }}><Tag color="#1D4ED8">{x.basis || "问题"}</Tag>{x.tried && <Tag color={C.ok}>亲手试用过</Tag>} {x.question}{x.highlight && <div style={{ fontSize: 14, color: "var(--mut)" }}>👍 {x.highlight}</div>}</div>)}
        </div>
      </div>
    </div>
  );
}

/** 第 1 次课学情问卷（李克特 5 级）：用于基于数据的学情分析，不计分 */
function Profile({ saved, onSaved }: { saved?: Record<string, number>; onSaved: () => void }) {
  const [v, setV] = useState<(number | null)[]>(PROFILE_ITEMS.map((it) => (saved ? saved[it.key] ?? null : null)));
  const [msg, setMsg] = useState("");
  useEffect(() => { if (saved) setV(PROFILE_ITEMS.map((it) => saved[it.key] ?? null)); }, [saved]);
  const submit = async () => {
    if (v.some((x) => x === null)) { setMsg("还有题目没选"); return; }
    try { await api("/api/me/answer", { body: { session_no: 1, item_key: "profile", answer: v } }); setMsg("已保存"); onSaved(); } catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div style={{ marginBottom: 14, padding: 12, borderRadius: 10, background: "var(--card2)", border: "1px solid var(--line)" }}>
      <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 4 }}>📋 学情问卷（8 题，不计分，帮老师了解全班起点）</div>
      <div style={{ fontSize: 14, color: "var(--mut)", marginBottom: 8 }}>1 = 很不符合，5 = 很符合</div>
      {PROFILE_ITEMS.map((it, i) => (
        <div key={it.key} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "6px 0", borderTop: i ? "1px solid var(--line)" : "none" }}>
          <span style={{ flex: "1 1 300px", fontSize: 15 }}>{i + 1}. {it.q}</span>
          <span style={{ display: "flex", gap: 4 }}>
            {[1, 2, 3, 4, 5].map((k) => <button key={k} onClick={() => setV(v.map((x, j) => (j === i ? k : x)))} style={{ width: 36, height: 32, borderRadius: 8, cursor: "pointer", fontFamily: "inherit", fontWeight: 700, border: `1.5px solid ${v[i] === k ? "#22D3EE" : "var(--line-strong)"}`, background: v[i] === k ? "color-mix(in srgb, #22D3EE 30%, transparent)" : "var(--card2)", color: "var(--ink)" }}>{k}</button>)}
          </span>
        </div>
      ))}
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}><Btn small onClick={submit}>{saved ? "更新问卷" : "提交问卷"}</Btn>{msg && <span style={{ fontSize: 14.5, color: msg === "已保存" ? lift(C.ok) : lift(C.danger) }}>{msg}</span>}</div>
    </div>
  );
}

const AI_USES = ["查资料 / 讲解概念", "起草文字", "整理访谈或数据", "生成数字用户 / 质询", "写代码 / 搭智能体", "做图或做页面", "没有使用 AI"];

/** AI 使用申报（学术诚信）：本次课用 AI 做了什么、哪些判断是自己做的 */
function AiDeclare({ no, saved, onSaved }: { no: number; saved?: { uses: string[]; judged: string }; onSaved: () => void }) {
  const [uses, setUses] = useState<string[]>(saved?.uses || []);
  const [judged, setJudged] = useState(saved?.judged || "");
  const [msg, setMsg] = useState("");
  useEffect(() => { if (saved) { setUses(saved.uses); setJudged(saved.judged); } }, [saved]);
  const toggle = (u: string) => setUses(u === "没有使用 AI" ? (uses.includes(u) ? [] : [u]) : uses.includes(u) ? uses.filter((x) => x !== u) : [...uses.filter((x) => x !== "没有使用 AI"), u]);
  const save = async () => { setMsg(""); try { await api("/api/me/answer", { body: { session_no: no, item_key: "ai_declare", answer: { uses, judged } } }); setMsg("已保存"); onSaved(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: "var(--card2)", border: "1px solid var(--line)" }}>
      <div style={{ fontSize: 15.5, fontWeight: 800, marginBottom: 6 }}>🧾 AI 使用申报{saved ? "（已申报，可修改）" : ""}</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {AI_USES.map((u) => <button key={u} onClick={() => toggle(u)} style={{ fontSize: 14, padding: "5px 12px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", border: `1.5px solid ${uses.includes(u) ? "#22D3EE" : "var(--line-strong)"}`, background: uses.includes(u) ? "color-mix(in srgb, #22D3EE 26%, transparent)" : "transparent", color: "var(--ink)" }}>{u}</button>)}
      </div>
      {!uses.includes("没有使用 AI") && <input style={field} value={judged} onChange={(e) => setJudged(e.target.value)} placeholder="哪些判断是你自己做的？核对了什么？如：AI 给的市场数据找不到出处，我没有采用" />}
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}><Btn small onClick={save}>{saved ? "更新申报" : "提交申报"}</Btn>{msg && <span style={{ fontSize: 14.5, color: msg === "已保存" ? lift(C.ok) : lift(C.danger) }}>{msg}</span>}</div>
    </div>
  );
}

/** 给你的下一步建议：按本人记录按规则生成（不调用模型、不打分） */
function Feedback({ stamp }: { stamp: number }) {
  const [items, setItems] = useState<{ level: string; title: string; text: string; href?: string }[]>([]);
  useEffect(() => { api<{ items: typeof items }>("/api/me/feedback").then((r) => setItems(r.items)).catch(() => setItems([])); }, [stamp]);
  if (!items.length) return null;
  const col = (l: string) => (l === "praise" ? "#4ADE80" : l === "focus" ? "#22D3EE" : "#FACC15");
  return (
    <div style={{ marginTop: 12 }}>
      <div style={{ fontSize: 15.5, fontWeight: 800, marginBottom: 6 }}>🧭 给你的下一步建议</div>
      <div style={{ display: "grid", gap: 6 }}>
        {items.map((t, i) => (
          <div key={i} style={{ padding: "8px 12px", borderRadius: 8, borderLeft: `4px solid ${col(t.level)}`, background: "var(--card2)", fontSize: 15 }}>
            <b>{t.title}</b>　{t.text} {t.href && <Link href={t.href} style={{ color: "#0891B2" }}>去看看 →</Link>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** 本课 AI 应用说明：应用环节、对应情境、设计目的、操作流程、预期效果（与教案、课件中的标注一致） */
function AiNotes({ uses }: { uses: AiUse[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Section title={<span>🤖 本课 AI 应用说明</span>} extra={<button onClick={() => setOpen(!open)} style={{ background: "none", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)", cursor: "pointer", padding: "4px 12px", fontFamily: "inherit" }}>{open ? "收起" : "展开"}</button>}>
      {!open ? <div style={{ fontSize: 15, color: "var(--mut)" }}>本课在 {uses.map((u) => u.phase).join("、")} 用到：{uses.map((u) => u.tool).join("；")}</div> : (
        <div style={{ display: "grid", gap: 8 }}>
          {uses.map((u, i) => (
            <div key={i} style={{ padding: 10, borderRadius: 8, background: "var(--card2)", fontSize: 14.5, lineHeight: 1.7 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}><Tag color={C.accent}>{u.phase}</Tag><b>{u.tool}</b><Tag color={C.warn}>{u.scene}</Tag></div>
              <div><b>设计目的：</b>{u.purpose}</div><div><b>操作流程：</b>{u.steps}</div><div><b>预期效果：</b>{u.expect}</div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

type AssistItem = { id: number; title: string; created_at: string; task: string; q: string; a: string; status: string; note?: string };

/** 小创 · 本课助手：辅助生成本课所需材料；每份草稿都要学生标记“核对后采用 / 不采用”，这条判断就是学习证据 */
function AssistPanel({ no }: { no: number }) {
  const [items, setItems] = useState<AssistItem[]>([]);
  const [tasks, setTasks] = useState<{ key: string; label: string }[]>([]);
  const [model, setModel] = useState(true);
  const [task, setTask] = useState("draft");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => {
    try { const r = await api<{ items: AssistItem[]; tasks: { key: string; label: string }[]; model: boolean }>(`/api/me/assist?session=${no}`); setItems(r.items); setTasks(r.tasks); setModel(r.model); } catch { /* 未登录等 */ }
  }, [no]);
  useEffect(() => { load(); }, [load]);
  const ask = async () => {
    setBusy(true); setMsg("");
    try { await api("/api/me/assist", { body: { session_no: no, task, text } }); setText(""); await load(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const pending = items.filter((x) => x.status === "draft").length;
  return (
    <Section title={<span>🤖 小创 · 本课助手</span>} extra={pending ? <Tag color={C.warn}>{pending} 份草稿待你判断</Tag> : undefined}>
      <div style={{ fontSize: 14.5, color: "var(--mut)", marginBottom: 10 }}>让小创帮你起草本课需要的材料、把想法写清楚、挑毛病或讲解概念。生成的都是<b>草稿</b>：你必须核对后选择“采用”（写你改了什么）或“不采用”（写为什么）——这条判断会作为你的学习证据留在档案里。</div>
      {!model && <div style={{ fontSize: 14.5, color: lift(C.warn), marginBottom: 8 }}>平台还没有配置大模型，暂时不能生成；请联系管理员。</div>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
        {tasks.map((t) => <button key={t.key} onClick={() => setTask(t.key)} style={{ fontSize: 14.5, padding: "6px 14px", borderRadius: 999, cursor: "pointer", fontFamily: "inherit", fontWeight: 700, border: `1.5px solid ${task === t.key ? "#22D3EE" : "var(--line-strong)"}`, background: task === t.key ? "color-mix(in srgb, #22D3EE 26%, transparent)" : "transparent", color: "var(--ink)" }}>{t.label}</button>)}
      </div>
      <textarea style={{ ...field, minHeight: 80 }} value={text} onChange={(e) => setText(e.target.value)} placeholder={task === "draft" ? "可选：补充你的项目情况或要求（如：面向钛材厂质检员的访谈提纲，10 个问题）" : "写下你的内容或问题"} />
      <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}>
        <Btn disabled={busy || !model} onClick={ask}>{busy ? "小创思考中…" : "让小创生成"}</Btn>
        {msg && <span style={{ fontSize: 14.5, color: lift(C.danger) }}>{msg}</span>}
      </div>
      <div style={{ display: "grid", gap: 10, marginTop: 12 }}>
        {items.map((it) => <AssistCard key={it.id} it={it} onDone={load} />)}
      </div>
    </Section>
  );
}

function AssistCard({ it, onDone }: { it: AssistItem; onDone: () => void }) {
  const [open, setOpen] = useState(it.status === "draft");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState("");
  const judge = async (decision: "adopt" | "reject") => {
    setMsg("");
    try { await api("/api/me/assist", { body: { action: "verify", id: it.id, decision, note } }); onDone(); } catch (e) { setMsg((e as Error).message); }
  };
  const st = it.status === "adopted" ? { t: "已核对采用", c: C.ok } : it.status === "rejected" ? { t: "未采用", c: C.danger } : { t: "草稿 · 待判断", c: C.warn };
  return (
    <div style={{ borderRadius: 10, border: "1px solid var(--line)", background: "var(--card2)", padding: 12 }}>
      <button onClick={() => setOpen(!open)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 8, alignItems: "center", width: "100%", flexWrap: "wrap" }}>
        <b style={{ fontSize: 15 }}>{it.title}</b><Tag color={st.c}>{st.t}</Tag>
        <span style={{ fontSize: 13.5, color: "var(--mut)", marginLeft: "auto" }}>{new Date(it.created_at).toLocaleString("zh-CN", { hour12: false })}</span>
      </button>
      {open && (
        <div style={{ marginTop: 8 }}>
          {it.q && <div style={{ fontSize: 14, color: "var(--mut)", marginBottom: 6, whiteSpace: "pre-wrap" }}>我的输入：{it.q}</div>}
          <div style={{ fontSize: 15, lineHeight: 1.75, whiteSpace: "pre-wrap", padding: 10, borderRadius: 8, background: "var(--field)" }}>{it.a}</div>
          <div style={{ fontSize: 13, color: "var(--mut)", marginTop: 4 }}>AI 生成内容，仅供参考；【待补】处需要你用真实信息补全。</div>
          {it.status === "draft" ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 8 }}>
              <input style={{ ...field, flex: "1 1 280px" }} value={note} onChange={(e) => setNote(e.target.value)} placeholder="采用：写你改了什么、核对了什么；不采用：写为什么" />
              <Btn small color={C.ok} onClick={() => judge("adopt")}>核对后采用</Btn>
              <Btn small ghost color={C.danger} onClick={() => judge("reject")}>不采用</Btn>
              {msg && <span style={{ fontSize: 14, color: lift(C.danger) }}>{msg}</span>}
            </div>
          ) : it.note && <div style={{ fontSize: 14.5, marginTop: 8 }}><b>我的判断：</b>{it.note}</div>}
        </div>
      )}
    </div>
  );
}

/** 课程思政 · 决策情境（沿用演知思政的知识点与思政融入图谱框架）：思政元素、情境、融入方式、思考题，学生可作答 */
function IdeologyCard({ no, saved, onSaved }: { no: number; saved?: string; onSaved: () => void }) {
  const r = ideologyOf(no);
  const [v, setV] = useState(saved || "");
  const [msg, setMsg] = useState("");
  useEffect(() => { setV(saved || ""); }, [saved]);
  if (!r) return null;
  const save = async () => { setMsg(""); try { await api("/api/me/answer", { body: { session_no: no, item_key: "ideology", answer: { text: v } } }); setMsg("已保存"); onSaved(); } catch (e) { setMsg((e as Error).message); } };
  return (
    <div id="ideology" style={{ margin: "0 0 12px", padding: 14, borderRadius: 14, background: "rgba(255,184,107,.08)", border: "1px solid rgba(255,184,107,.35)", scrollMarginTop: 90 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
        <b style={{ fontSize: 15.5 }}>💭 今天的思考</b><Tag color="#DC2626">{r.element}</Tag><span style={{ fontSize: 14, color: "var(--mut)" }}>{r.short}</span>
      </div>
      <div style={{ fontSize: 15, lineHeight: 1.75 }}><b>情境（{r.project}）：</b>{r.scene}</div>
      <div style={{ fontSize: 14.5, color: "var(--mut)", margin: "4px 0" }}>关联知识：{r.knowledge} · 融入方式：{r.method}</div>
      <div style={{ fontSize: 15, fontWeight: 700, margin: "6px 0" }}>❓ {r.question}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input style={{ ...field, flex: "1 1 300px" }} value={v} onChange={(e) => setV(e.target.value)} placeholder="写下你的判断和理由（可选）" />
        <Btn small onClick={save}>{saved ? "更新" : "提交"}</Btn>
        {msg && <span style={{ fontSize: 14, alignSelf: "center", color: msg === "已保存" ? lift(C.ok) : lift(C.danger) }}>{msg}</span>}
      </div>
      <div style={{ fontSize: 12.5, color: "var(--mut)", marginTop: 4 }}>来源：{r.source}</div>
    </div>
  );
}
