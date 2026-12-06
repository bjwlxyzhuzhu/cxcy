"use client";
// 我的课程：《创新创业基础》44 课时 = 理论 30 + 上机 14，共 22 次课，按“智能体作品生命线”的 9 个阶段排列。
// 阶段状态取自成长档案（由真实记录与教师确认判定）；第 1 次课做证据意识前测，第 2 次课选方向，第 22 次课做后测。
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import LearnChrome from "../learn/LearnChrome";
import { Section, lift } from "@/components/ui/kit";
import { api } from "@/components/arena/ui";
import { STAGES, SESSIONS, HOURS } from "@/lib/curriculum";
import { REGION_THEMES } from "@/lib/course";
type StageState = { key: string; status: "done" | "doing" | "todo"; at: string | null };
type Archive = { project: { id: string; name: string } | null; stages: StageState[]; tests: { pre: { score: number } | null; post: { score: number } | null } };
type Answer = { session_no: number; item_key: string; answer: string | Record<string, unknown> };
type Me = { role: string; class: string; teachers: number };
const TYPE = { theory: { label: "理论 · BOPPPS", color: lift("#1D4ED8") }, lab: { label: "上机 · PDCA", color: lift("#C2410C") } };

export default function CoursePage() {
  const [me, setMe] = useState<Me | null>(null);
  const [ar, setAr] = useState<Archive | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [offline, setOffline] = useState<number[]>([]);
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [open, setOpen] = useState<number>(0);
  const load = useCallback(async () => {
    try {
      const [m, a, ans] = await Promise.all([api<Me>("/api/me/class"), api<Archive>("/api/me/archive"), api<{ items: Answer[]; offline?: number[] }>("/api/me/answer")]);
      setMe(m); setAr(a); setAnswers(ans.items); setOffline(ans.offline || []); setAuthed(true);
      setOpen((o) => o || (STAGES.find((s) => a.stages.find((x) => x.key === s.key)?.status !== "done")?.no ?? 9));
    } catch (e) { if (/未登录/.test((e as Error).message)) setAuthed(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const stState = (key: string) => ar?.stages.find((s) => s.key === key)?.status || "todo";
  // 完成 = 交了课后反思，或前 19 次课“线下已完成 · 系统补录”（后者只是标记，单独显示）
  const reflected = new Set(answers.filter((a) => a.item_key === "reflect").map((a) => a.session_no));
  const off = new Set(offline.filter((n) => !reflected.has(n)));
  const doneN = reflected.size + off.size;
  const nextS = SESSIONS.find((s) => !reflected.has(s.no) && !off.has(s.no));
  return (
    <LearnChrome title="课程" subtitle={`《创新创业基础》· ${HOURS.theory + HOURS.lab} 课时（理论 ${HOURS.theory} + 上机 ${HOURS.lab}）· 22 次课走完一件智能体作品的生命线`}>
      {authed === false && <Section>请先登录，登录后这里会显示你的课程进度。</Section>}
      {authed && ar && (
        <div style={{ display: "grid", gap: 18 }}>
          {/* 接着上哪一节：第一节还没交课后反思的课 */}
          <section className="glass co-hero">
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="co-k">{me?.class ? `${me.class} · ` : ""}已完成 {doneN} / 22 次课{off.size ? `（其中 ${off.size} 次线下完成 · 系统补录）` : ""}</div>
              {nextS ? <h2 className="co-h"><em>{String(nextS.no).padStart(2, "0")}</em>{nextS.title}</h2> : <h2 className="co-h">22 次课全部完成</h2>}
              {nextS && <p className="co-p">本次留下：{nextS.outputs}</p>}
            </div>
            {nextS && <Link href={`/course/${nextS.no}`} className="co-go">进入这节课 →</Link>}
          </section>
          <div style={{ fontSize: 14, color: "var(--mut)", margin: "0 2px 8px" }}>说明：线下补录只标记“已上过课”；下面 9 个阶段按项目里真实提交的成果判定，所以补录后仍可能显示“未开始”，属正常。</div>
          {/* 9 个阶段：只展开一个，课次一行一个 */}
          <div style={{ display: "grid", gap: 10 }}>
            {STAGES.map((stage) => {
              const st = stState(stage.key), on = open === stage.no;
              const list = SESSIONS.filter((s) => s.stage === stage.key);
              return (
                <div key={stage.key} className={"glass co-stage" + (on ? " on" : "")}>
                  <button type="button" onClick={() => setOpen(on ? 0 : stage.no)} className="co-sh" aria-expanded={on}>
                    <b className={"co-dot " + st}>{st === "done" ? "✓" : stage.no}</b>
                    <span style={{ flex: 1, minWidth: 0 }}><span className="co-sl">{stage.label}</span><span className="co-sg">{stage.goal}</span></span>
                    <span className="co-tag">第 {list[0].no}{list.length > 1 ? `–${list[list.length - 1].no}` : ""} 次</span>
                    <span className="co-tag">{st === "done" ? "已完成" : st === "doing" ? "进行中" : "未开始"}</span>
                  </button>
                  {on && (
                    <div className="co-list">
                      <div className="co-when">完成标志：{stage.doneWhen}</div>
                      {list.map((s) => (
                        <Link key={s.no} href={`/course/${s.no}`} className="co-row">
                          <b className={reflected.has(s.no) || off.has(s.no) ? "ok" : ""}>{reflected.has(s.no) || off.has(s.no) ? "✓" : s.no}</b>
                          <span style={{ flex: 1, minWidth: 0 }}>{s.title}</span>
                          {off.has(s.no) && <span className="co-tag" title="平台上线前已在线下上完；只记已上过，没有作答记录">线下完成</span>}
                          {s.open && <span className="co-tag hot">公开课</span>}
                          <span className="co-tag">{TYPE[s.type].label}</span>
                          <span className="co-arrow">→</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <details className="glass co-fold">
            <summary>选题方向参考（区域产业）</summary>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 10, marginTop: 12 }}>
              {REGION_THEMES.map((t) => (
                <div key={t.key} style={{ borderRadius: 12, padding: 12, border: "1px solid var(--line)", background: "var(--card2)" }}>
                  <div style={{ fontSize: 15, fontWeight: 700 }}>{t.label}</div>
                  <div style={{ fontSize: 14.5, color: "var(--mut)", marginTop: 4, lineHeight: 1.6 }}>{t.hint}</div>
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
      <style dangerouslySetInnerHTML={{ __html: `
        .co-hero{border-radius:24px;padding:30px 36px;display:flex;align-items:center;gap:24px;flex-wrap:wrap}
        .co-k{font-size:14px;color:var(--cyan);letter-spacing:.1em;font-weight:700}
        .co-h{font-size:32px;margin:8px 0 6px;line-height:1.3;color:var(--ink)}
        .co-h em{font-style:normal;font-family:Consolas,monospace;margin-right:12px;background:linear-gradient(90deg,#4F6BED,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .co-p{color:var(--mut);font-size:15.5px}
        .co-go{display:inline-flex;align-items:center;height:52px;padding:0 26px;border-radius:14px;background:var(--pill);color:#fff;font-weight:700;font-size:16px;text-decoration:none;box-shadow:0 10px 28px rgba(0,0,0,.3),inset 0 1px 0 rgba(255,255,255,.35)}
        .co-stage{border-radius:18px;overflow:hidden}
        .co-stage.on{border-color:rgba(56,214,255,.45)}
        .co-sh{width:100%;display:flex;align-items:center;gap:14px;padding:14px 18px;background:none;border:0;cursor:pointer;font:inherit;text-align:left;color:var(--ink)}
        .co-dot{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;flex:none;font-family:Consolas,monospace;font-size:15px;background:#fff;border:2px solid var(--line)}
        .co-dot.done{background:#4F6BED;border-color:#4F6BED;color:#fff}.co-dot.doing{border-color:#38D6FF;color:#0891B2}
        .co-sl{font-size:17px;font-weight:800;margin-right:12px}.co-sg{font-size:14.5px;color:var(--mut)}
        .co-tag{font-size:13px;color:var(--mut);padding:3px 10px;border-radius:999px;background:var(--card2);border:1px solid var(--line);white-space:nowrap}
        .co-tag.hot{color:#B45309;border-color:rgba(255,184,107,.45)}
        .co-list{padding:0 18px 16px 72px;display:grid;gap:6px}
        .co-when{font-size:14px;color:var(--mut);margin-bottom:4px}
        .co-row{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:12px;background:var(--card2);border:1px solid transparent;color:var(--ink);text-decoration:none;font-size:15.5px;transition:border-color .2s,transform .2s}
        .co-row:hover{border-color:var(--cyan);transform:translateX(3px)}
        .co-row b{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;flex:none;font-family:Consolas,monospace;font-size:13px;border:1.5px solid var(--line)}
        .co-row b.ok{background:#4F6BED;border-color:#4F6BED;color:#fff}
        .co-arrow{color:var(--cyan)}
        .co-fold{border-radius:20px;padding:16px 22px}.co-fold summary{cursor:pointer;font-weight:700}
      ` }} />
    </LearnChrome>
  );
}
