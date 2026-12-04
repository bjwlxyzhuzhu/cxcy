"use client";
// 学生“今天”页（2026-12-03 简化首页）：只放三件事——下一步、这节课、还没做完的小事。
// 全部来自数据库真实记录：下一步 = 当前项目产品线进度；这节课 = 第一节还没写课后反思的课；
// 小事 = 个性化学习建议（lib/feedback.ts 按本人记录生成）。不写死任何成果数据。
import { useEffect, useState } from "react";
import Link from "next/link";
import { ideologyOf } from "@/lib/ideology";
import AppShell from "@/components/AppShell";
import { STEP_GUIDE, getCurrentProject, setCurrentProject } from "@/lib/ontology/pipeline";
import { SESSIONS } from "@/lib/curriculum";
import { contentOf } from "@/lib/session-content";
type Step = { step: number; label: string; status: "done" | "doing" | "todo" | "soon" };
type Progress = { project: { id: string; name: string }; steps: Step[]; current: number; done: number };
type Tip = { level: "focus" | "tip" | "praise"; title: string; text: string; href?: string };
type Data =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "ok"; pr: Progress | null; grp: { no: number | null; lead: boolean } | null; sessionNo: number | null; tips: Tip[] };

const get = (u: string) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));

export default function TodayPage() {
  const [d, setD] = useState<Data>({ kind: "loading" });
  const [go, setGo] = useState(false);
  useEffect(() => {
    let alive = true;
    (async () => {
      const me = await get("/api/auth/me").catch(() => null);
      if (!me?.user) { if (alive) setD({ kind: "guest" }); return; }
      const [list, ans, fb] = await Promise.all([get("/api/ontology/project"), get("/api/me/answer"), get("/api/me/feedback")].map((p) => p.catch(() => null)));
      let pr: Progress | null = null;
      const items: { id: string; group_no: number | null; role: string }[] = list?.items || [];
      let grp: { no: number | null; lead: boolean } | null = null;
      if (items.length) {
        const saved = getCurrentProject();
        const p = items.find((x) => x.id === saved) || items[0];
        if (p.id !== saved) setCurrentProject(p.id);
        grp = { no: p.group_no, lead: p.role === "owner" };
        pr = await get(`/api/ontology/progress?project_id=${p.id}`).catch(() => null);
      }
      // 这节课：按课次顺序，第一节还没交“课后反思”的课
      const reflected = new Set<number>(((ans?.items || []) as { session_no: number; item_key: string }[]).filter((r) => r.item_key === "reflect").map((r) => r.session_no));
      const next = SESSIONS.find((s) => !reflected.has(s.no));
      if (alive) setD({ kind: "ok", pr, grp, sessionNo: next ? next.no : null, tips: ((fb?.items || []) as Tip[]).filter((t) => t.level !== "praise" && !(next && t.title.includes(`第 ${next.no} 次课`))).slice(0, 2) });
    })();
    return () => { alive = false; };
  }, []);
  useEffect(() => { if (d.kind === "ok") requestAnimationFrame(() => setTimeout(() => setGo(true), 120)); }, [d.kind]);
  const now = new Date();
  const dateText = `${now.getMonth() + 1} 月 ${now.getDate()} 日 星期${"日一二三四五六"[now.getDay()]}`;
  if (d.kind !== "ok") {
    return (
      <AppShell title="今天" subtitle={dateText}>
        <div className="glass" style={{ borderRadius: 22, padding: 28, fontSize: 16, color: "var(--mut)" }}>
          {d.kind === "loading" ? "正在读取你的进度…" : <>请先 <Link href="/" style={{ color: "var(--cyan)" }}>登录</Link>，再查看今天要做的事。</>}
        </div>
      </AppShell>
    );
  }
  const { pr, grp, sessionNo, tips } = d;
  const cur = pr ? Math.min(Math.max(pr.current, 1), 8) : 1;
  const guide = STEP_GUIDE[cur - 1];
  const doneN = pr?.done || 0;
  const s = sessionNo ? SESSIONS.find((x) => x.no === sessionNo) : null;
  const sc = sessionNo ? contentOf(sessionNo) : null;
  const R = 50, LEN = 2 * Math.PI * R;
  return (
    <AppShell title="今天" subtitle={dateText + (s ? ` · 第 ${s.no} 次课` : "")}>
      <div className="td-grid">
        {/* 下一步：全页唯一的主角 */}
        <section className="glass td-focus td-rise">
          <div style={{ minWidth: 0 }}>
            <span className="td-k">→ 下一步{pr ? ` · ${grp?.no ? `第 ${grp.no} 组 · ` : ""}${pr.project.name}` : ""}{grp?.lead && <span className="td-lead">团队负责人</span>}</span>
            {pr ? (
              <>
                <h2 className="td-h"><em>{String(cur).padStart(2, "0")}</em>{guide.label}</h2>
                <p className="td-p">{guide.goal}。{guide.you}。</p>
                <div className="td-btns">
                  <Link href={guide.tools[0]?.href || "/studio"} className="td-btn pri">开始这一步</Link>
                  <Link href="/studio" className="td-btn sec">打开项目工作台</Link>
                </div>
              </>
            ) : (
              <>
                <h2 className="td-h">先建一个项目</h2>
                <p className="td-p">和队友在项目工作台里建好项目，之后每一步的产出都会归到同一条产品线上。</p>
                <div className="td-btns"><Link href="/studio" className="td-btn pri">去建项目</Link></div>
              </>
            )}
          </div>
          {pr && (
            <div className="td-ring" aria-label={`已完成 ${doneN} / 8 步`}>
              <svg viewBox="0 0 120 120">
                <defs><linearGradient id="tdg" x1="0" x2="1"><stop offset="0" stopColor="#8B7BFF" /><stop offset="1" stopColor="#38D6FF" /></linearGradient></defs>
                <circle cx="60" cy="60" r={R} stroke="var(--line)" strokeWidth="10" fill="none" />
                <circle cx="60" cy="60" r={R} stroke="url(#tdg)" strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray={LEN}
                  strokeDashoffset={go ? LEN * (1 - doneN / 8) : LEN} style={{ transition: "stroke-dashoffset 1.6s cubic-bezier(.2,.9,.2,1)" }} />
              </svg>
              <div className="td-ringT"><b>{doneN}/8</b><small>已完成的步</small></div>
            </div>
          )}
        </section>
        {/* 这节课 */}
        <aside className="glass td-side td-rise" style={{ animationDelay: ".08s" }}>
          <div className="td-cardH"><h3>这节课</h3>{s && <Link href={`/course/${s.no}`}>进入课堂 →</Link>}</div>
          {s ? (
            <>
              <div className="td-title">第 {s.no} 次 · {s.title}</div>
              <div className="td-tl">
                {sc?.timeline
                  ? sc.timeline.map((t) => <div key={t.at}><time>{t.at}</time><i /><span>{t.step}</span></div>)
                  : (sc?.goals || []).map((g, i) => <div key={i}><time>目标 {i + 1}</time><i /><span>{g}</span></div>)}
              </div>
            </>
          ) : <div className="td-p">所有课次的课后反思都交齐了。</div>}
          {s && ideologyOf(s.no) && (
            <Link href={`/course/${s.no}#ideology`} className="td-think">
              <small>今天的思考 · {ideologyOf(s.no)!.element}</small>
              <span>{ideologyOf(s.no)!.short}</span>
            </Link>
          )}
          <div className="td-todo">
            <h4>{tips.length ? `还有 ${tips.length} 件小事` : "没有待办的小事"}</h4>
            {tips.map((t) => {
              const body = <><span className="td-dot">✓</span><span><b>{t.title}</b><small>{t.text}</small></span></>;
              return t.href ? <Link key={t.title} href={t.href} className="td-chip">{body}</Link> : <div key={t.title} className="td-chip">{body}</div>;
            })}
          </div>
        </aside>
        {/* 产品线 8 步 */}
        <section className="glass td-line td-rise" style={{ animationDelay: ".16s" }}>
          <div className="td-cardH"><h3>产品线 · V0.1 → V1.0</h3><span>{pr ? `第 ${cur} / 8 步` : "还没有项目"}</span></div>
          <div className="td-steps" style={{ ["--p" as string]: go && pr ? Math.max(0, (cur - 1) / 7) : 0 }}>
            {STEP_GUIDE.map((g) => {
              const st = pr?.steps.find((x) => x.step === g.step)?.status;
              const cls = g.step === cur && pr ? "cur" : st === "done" ? "ok" : "";
              return (
                <div key={g.step} className={"td-st " + cls}>
                  <b>{String(g.step).padStart(2, "0")}</b>{g.label}
                  <small>{cls === "cur" ? "你在这里" : st === "done" ? "已完成" : " "}</small>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .td-grid{display:grid;grid-template-columns:minmax(0,1fr) 380px;grid-template-rows:auto auto;gap:20px}
        .td-focus{border-radius:24px;padding:40px 44px;display:flex;gap:32px;align-items:center;min-height:300px}
        .td-k{font-size:14px;color:var(--cyan);letter-spacing:.1em;font-weight:700}
        .td-think{display:grid;gap:4px;margin-top:14px;padding:12px 14px;border-radius:14px;text-decoration:none;color:var(--ink);background:rgba(255,184,107,.08);border:1px solid rgba(255,184,107,.35);transition:transform .2s}
        .td-think:hover{transform:translateX(3px)}
        .td-think small{font-size:12.5px;color:#FFD18A;letter-spacing:.06em;font-weight:700}.td-think span{font-size:14.5px;line-height:1.6}
        .td-lead{margin-left:10px;font-size:12.5px;letter-spacing:0;padding:2px 9px;border-radius:999px;color:#FFD18A;border:1px solid rgba(255,209,138,.5);background:rgba(255,184,107,.12)}
        .td-h{font-size:42px;margin:12px 0 10px;line-height:1.15;letter-spacing:.02em;color:var(--ink)}
        .td-h em{font-style:normal;font-family:Consolas,monospace;margin-right:12px;background:linear-gradient(90deg,#8B7BFF,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .td-p{color:var(--mut);font-size:17px;line-height:1.75;max-width:620px}
        .td-btns{display:flex;gap:12px;margin-top:24px;flex-wrap:wrap}
        .td-btn{height:52px;padding:0 26px;border-radius:14px;display:inline-flex;align-items:center;font-size:16px;font-weight:700;text-decoration:none;transition:transform .2s}
        .td-btn:hover{transform:translateY(-2px)}
        .td-btn.pri{background:var(--pill);color:#fff;box-shadow:0 10px 28px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.35)}
        .td-btn.sec{background:var(--glass2);border:1px solid var(--line);color:var(--ink)}
        .td-ring{flex:none;width:190px;height:190px;position:relative;margin-left:auto}
        .td-ring svg{width:100%;height:100%;transform:rotate(-90deg)}
        .td-ringT{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
        .td-ringT b{font-size:46px;font-family:Consolas,monospace;line-height:1}
        .td-ringT small{color:var(--mut);font-size:14px;margin-top:6px}
        .td-side{grid-row:1/3;grid-column:2;border-radius:24px;padding:24px;display:flex;flex-direction:column}
        .td-cardH{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}
        .td-cardH h3{font-size:19px;color:var(--ink)}
        .td-cardH a,.td-cardH span{color:var(--mut);font-size:14px;text-decoration:none}
        .td-cardH a:hover{color:var(--cyan)}
        .td-title{font-size:16px;font-weight:700;margin-bottom:10px;line-height:1.5}
        .td-tl{position:relative;display:flex;flex-direction:column}
        .td-tl::before{content:"";position:absolute;left:79px;top:14px;bottom:14px;width:2px;background:var(--line)}
        .td-tl div{position:relative;display:flex;align-items:center;gap:12px;padding:7px 4px;font-size:15px}
        .td-tl time{width:62px;flex:none;font-family:Consolas,monospace;color:var(--mut);font-size:13px}
        .td-tl i{width:10px;height:10px;border-radius:50%;border:2px solid var(--mut);background:#0c0f2a;flex:none;z-index:1}
        .td-tl span{min-width:0}
        .td-todo{margin-top:auto;padding-top:18px;display:flex;flex-direction:column;gap:10px}
        .td-todo h4{font-size:14px;color:var(--mut);font-weight:400}
        .td-chip{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border-radius:14px;background:var(--glass2);border:1px solid var(--line);color:var(--ink);text-decoration:none;transition:border-color .2s}
        a.td-chip:hover{border-color:var(--cyan)}
        .td-chip b{display:block;font-size:15px}.td-chip small{display:block;color:var(--mut);font-size:13.5px;line-height:1.5;margin-top:2px}
        .td-dot{width:28px;height:28px;border-radius:9px;display:grid;place-items:center;background:var(--pill);color:#fff;flex:none;font-size:14px}
        .td-line{border-radius:24px;padding:24px 34px 28px}
        .td-steps{position:relative;display:grid;grid-template-columns:repeat(8,1fr);margin-top:6px}
        .td-steps::before,.td-steps::after{content:"";position:absolute;left:6.25%;top:22px;height:4px;border-radius:4px}
        .td-steps::before{right:6.25%;background:var(--line)}
        .td-steps::after{width:calc(87.5% * var(--p,0));background:linear-gradient(90deg,#8B7BFF,#38D6FF);transition:width 1.4s cubic-bezier(.2,.9,.2,1)}
        .td-st{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;gap:8px;font-size:15px;color:var(--mut);text-align:center}
        .td-st b{width:48px;height:48px;border-radius:50%;display:grid;place-items:center;font-family:Consolas,monospace;font-size:16px;background:#0c0f2a;border:2px solid var(--line)}
        .td-st.ok{color:var(--ink)}.td-st.ok b{background:#7C6BFF;border-color:#7C6BFF;color:#fff}
        .td-st.cur{color:var(--ink);font-weight:700}
        .td-st.cur b{border:3px solid #38D6FF;color:#38D6FF;box-shadow:0 0 0 8px rgba(56,214,255,.18),0 0 30px rgba(56,214,255,.6)}
        .td-st small{font-size:13px;color:var(--mut);font-weight:400}
        .td-rise{opacity:0;transform:translateY(18px);animation:tdRise .8s cubic-bezier(.2,.9,.2,1) forwards}
        @keyframes tdRise{to{opacity:1;transform:none}}
        @media (prefers-reduced-motion:reduce){.td-rise{animation:none;opacity:1;transform:none}}
        @media (max-width:1100px){.td-grid{grid-template-columns:1fr}.td-side{grid-row:auto;grid-column:auto}.td-focus{flex-wrap:wrap}.td-steps{grid-template-columns:repeat(4,1fr);row-gap:18px}.td-steps::before,.td-steps::after{display:none}}
      ` }} />
    </AppShell>
  );
}
