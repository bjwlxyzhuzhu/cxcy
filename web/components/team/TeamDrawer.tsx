"use client";
// 小组面板（2026-12-07 改）：学生自己选组、选身份。
//   组长：认领一个还没人带的组，定题目、写项目情景；原来有项目的直接沿用，资料不丢。
//   组员：加入已有组长的组，分工现在填或以后再填；填好后组内显示“张*”（只露姓）而不是学号（不计分）。
// 组员可以自己退出、重新选组；组长可以移出组员。
// 组长没写情景时，按本地产业、文旅、农业、社会服务、教育推荐题目。
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/components/arena/ui";
import { BAOJI_SCENARIOS, type Scenario } from "@/lib/baoji-scenarios";
export type TeamProject = { id: string; name: string; role: string; members: number; group_no: number | null };

type Member = { label: string; account: string; role: string; duty: string; me: boolean };
type Team = { taken: { group_no: number; name: string; members?: number; lead?: string }[]; members: Member[]; free: string[]; scenario?: string };
const DUTY_HINTS = ["用户访谈", "原型设计", "数据与本体", "市场调研", "财务测算", "路演答辩"];
const GROUPS = [1, 2, 3, 4, 5, 6, 7, 8];
const SEATS_PER_GROUP = 6;
// 三张双人长条桌拼成三角形（与课堂大屏分组图同一画法）；座位坐在三角形外侧
const W = 560, H = 340;
const TP = [{ x: 280, y: 50 }, { x: 160, y: 250 }, { x: 400, y: 250 }];
const TG = { x: 280, y: (50 + 250 + 250) / 3 };
const TE: [number, number][] = [[0, 1], [1, 2], [2, 0]];
const TSEAT = TE.flatMap(([a, b]) => [0.27, 0.73].map((t) => {
  // 沿桌子方向取两个座位，再沿桌子的法线方向往三角形外侧挪
  const x = TP[a].x + (TP[b].x - TP[a].x) * t, y = TP[a].y + (TP[b].y - TP[a].y) * t;
  const ex = TP[b].x - TP[a].x, ey = TP[b].y - TP[a].y, l = Math.hypot(ex, ey);
  let nx = -ey / l, ny = ex / l;
  if ((x + nx - TG.x) ** 2 + (y + ny - TG.y) ** 2 < (x - TG.x) ** 2 + (y - TG.y) ** 2) { nx = -nx; ny = -ny; }
  return { x: x + nx * 72, y: y + ny * 56 };
}));

export default function TeamDrawer({ project, onChanged, children }: { project?: TeamProject; onChanged: (pid?: string) => Promise<void> | void; children?: React.ReactNode }) {
  const [team, setTeam] = useState<Team>({ taken: [], members: [], free: [] });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [gno, setGno] = useState<number | 0>(0);
  const [scen, setScen] = useState("");
  const [duty, setDuty] = useState("");
  const [recoAt, setRecoAt] = useState(0);
  const [ident, setIdent] = useState<"" | "lead" | "member">("");
  const owner = project?.role === "owner";
  const load = useCallback(async () => {
    try { setTeam(await api<Team>(`/api/ontology/team${project ? `?project_id=${project.id}` : ""}`)); }
    catch (e) { setMsg("✗ " + (e as Error).message); }
  }, [project]);
  useEffect(() => { load(); }, [load]);
  // 正在编辑（还没保存）时，后台刷新不覆盖输入框；换了项目或保存成功后才用服务器上的值
  const dirty = useRef(false);
  const lastPid = useRef<string | undefined>(undefined);
  const [saveNote, setSaveNote] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (!dirty.current) setScen(team.scenario || ""); setDuty(team.members.find((m) => m.me)?.duty || ""); }, [team]);
  useEffect(() => {
    const switched = lastPid.current !== project?.id;
    lastPid.current = project?.id;
    if (switched) { dirty.current = false; setSaveNote(null); }
    if (!dirty.current) { setName(project?.name || ""); setGno(project?.group_no || 0); }
  }, [project]);
  const edit = <T,>(set: (v: T) => void) => (v: T) => { dirty.current = true; setSaveNote(null); set(v); };
  const act = async (body: Record<string, unknown>, ok: string, nextPid?: string, onSaved?: () => void) => {
    setBusy(true); setMsg("");
    try { const r = await api<{ id?: string }>("/api/ontology/action", { body }); onSaved?.(); setMsg("✓ " + ok); await onChanged(nextPid ?? r?.id); await load(); return true; }
    catch (e) { setMsg("✗ " + (e as Error).message); return false; }
    finally { setBusy(false); }
  };
  const takenBy = (n: number) => team.taken.find((t) => t.group_no === n && n !== project?.group_no);
  const ownerLabel = team.members.find((m) => m.role === "owner")?.label;
  const me = team.members.find((m) => m.me);
  // 推荐：本地情景，一次给 3 个，可以换一批
  const recos = [0, 1, 2].map((k) => BAOJI_SCENARIOS[(recoAt * 3 + (project?.group_no || 1) * 2 + k * 4) % BAOJI_SCENARIOS.length]); // 间隔 4 取，三条尽量来自不同领域
  const applyReco = (r: Scenario) => { dirty.current = true; setName(r.title); setScen(r.scenario); };
  const Recos = (
    <div className="tm-reco">
      <div className="tm-reco-h"><span>没想好？试试本地产业题目</span><button type="button" onClick={() => setRecoAt(recoAt + 1)}>换一批</button></div>
      {recos.map((r) => (
        <button key={r.title} type="button" className="tm-reco-i" onClick={() => applyReco(r)}>
          <em>{r.field}</em><b>{r.title}</b><span>{r.scenario}</span>
        </button>
      ))}
    </div>
  );
  // 还没有组：没有项目，或者自己原来的项目还没选组号（老师“重新分组”后就是这样）
  const ownOld = project && owner && !project.group_no ? project : undefined;
  const needPick = !project || !!ownOld;
  const JoinPanel = (
    <div className="tm-sec">
      <div className="tm-h">选择分组与身份 <small>全班 8 组，每组最多 {SEATS_PER_GROUP} 人</small></div>
      <p className="tm-p">
        先选身份：<b>组长</b>认领一个还没人带的组，定题目和项目情景；<b>组员</b>加入已经有组长的组，分工可以现在填，也可以以后再填。
        {ownOld && <>你原来的项目「{ownOld.name}」和里面的资料都还在：当组长就直接沿用它。</>}
      </p>
      <div className="tm-ident" role="radiogroup" aria-label="选择身份">
        {(["lead", "member"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={ident === k} className={"tm-id" + (ident === k ? " on" : "")} onClick={() => { setIdent(k); setGno(0); setMsg(""); }}>
            <b>{k === "lead" ? "我当组长" : "我当组员"}</b>
            <span>{k === "lead" ? "认领空组，定题目和情景，带着大家做项目" : "加入已有组长的组，填自己的分工"}</span>
          </button>
        ))}
      </div>
      {ident && (
        <div className="tm-jgs" role="radiogroup" aria-label="选择组号">
          {GROUPS.map((n) => {
            const t = team.taken.find((g) => g.group_no === n);
            const cnt = t?.members ?? 0, full = !!t && cnt >= SEATS_PER_GROUP;
            const off = ident === "lead" ? !!t : !t || full;
            const on = gno === n;
            return (
              <button key={n} type="button" role="radio" aria-checked={on} disabled={off} className={"tm-jg" + (on ? " on" : "") + (off ? " off" : "")} onClick={() => setGno(n)}
                title={off ? (ident === "lead" ? "这一组已经有组长" : !t ? "这一组还没有组长" : "这一组已满") : `第 ${n} 组`}>
                <b>第 {n} 组</b>
                {t ? <><span className="nm">{t.name}</span><span>组长 {t.lead || "—"} · {cnt}/{SEATS_PER_GROUP} 人{full ? " · 已满" : ""}</span></>
                  : <span>{ident === "lead" ? "空组，可以认领" : "还没有组长"}</span>}
              </button>
            );
          })}
        </div>
      )}
      {ident === "lead" && (
        <>
          <input value={name} onChange={(e) => edit(setName)(e.target.value)} placeholder="本组项目题目，例如：猕猴桃产销助手" className="tm-in" aria-label="项目题目" />
          <textarea value={scen} onChange={(e) => edit(setScen)(e.target.value)} placeholder="项目情景：谁、在什么场景、遇到什么问题（课堂“本体拼图”会直接用它当情景卡）" className="tm-in tm-ta" maxLength={400} aria-label="项目情景" />
          {!scen.trim() && Recos}
          <button type="button" className="tm-go" disabled={busy || !name.trim() || !gno}
            onClick={() => ownOld
              ? act({ action: "project.update", project_id: ownOld.id, name: name.trim(), group_no: gno, scenario: scen.trim() }, `已成为第 ${gno} 组组长`, ownOld.id, () => { dirty.current = false; })
              : act({ action: "project.create", name: name.trim(), group_no: gno, scenario: scen.trim() }, `已成为第 ${gno} 组组长`)}>
            {!gno ? "先选一个空组" : !name.trim() ? "先填题目" : `成为第 ${gno} 组组长`}
          </button>
        </>
      )}
      {ident === "member" && (
        <>
          {team.taken.length === 0 && <p className="tm-p" style={{ color: "#B45309" }}>本班还没有组长认领小组。等组长选好组号后刷新这里，或者你来当组长。</p>}
          <input value={duty} onChange={(e) => setDuty(e.target.value)} maxLength={16} placeholder="我的分工（可以以后再填），例如：用户访谈" className="tm-in" aria-label="我的分工" />
          <div className="tm-hints">{DUTY_HINTS.map((h) => <button key={h} type="button" onClick={() => setDuty(h)}>{h}</button>)}</div>
          <button type="button" className="tm-go" disabled={busy || !gno}
            onClick={() => act({ action: "project.join", group_no: gno, duty: duty.trim() }, `已作为组员加入第 ${gno} 组`)}>
            {gno ? `以组员身份加入第 ${gno} 组` : "先选一个有组长的组"}
          </button>
        </>
      )}
    </div>
  );
  // 8 个组号做成一排“桌位”：占用的变暗，自己的高亮
  const GroupPicker = (
    <div className="tm-groups" role="radiogroup" aria-label="选择组号">
      {GROUPS.map((n) => {
        const t = takenBy(n);
        const mineNo = n === gno;
        return (
          <button key={n} type="button" role="radio" aria-checked={mineNo} disabled={!!t} title={t ? `已被「${t.name}」占用` : `第 ${n} 组`}
            className={"tm-g" + (mineNo ? " on" : "") + (t ? " off" : "")} onClick={() => edit(setGno)(n)}>
            <b>{n}</b><span>{t ? "已占" : mineNo ? "本组" : "空"}</span>
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="glass tm">
      {needPick && JoinPanel}
      {project && !ownOld && (
        <>
          <div className="tm-head">
            <span className="tm-no">{project.group_no ? `第 ${project.group_no} 组` : "未定组号"}</span>
            <b className="tm-name">{project.name}</b>
            <span className={"tm-role" + (owner ? " lead" : "")}>{owner ? "团队负责人" : "组员"}</span>
          </div>
          {/* 6 个座位：三张双人长条桌拼成三角形 */}
          <div className="tm-tri" aria-label={`本组 ${team.members.length} / ${SEATS_PER_GROUP} 人`}>
            {Array.from({ length: SEATS_PER_GROUP }).map((_, i) => {
              const m = team.members[i];
              return (
                <div key={i} className={"tm-seat" + (m ? " full" : "") + (m?.role === "owner" ? " lead" : "")} style={{ left: `${(TSEAT[i].x / W) * 100}%`, top: `${(TSEAT[i].y / H) * 100}%` }}>
                  {m ? <><b>{m.label}{m.me ? "（我）" : ""}</b><span className={m.duty ? "duty" : ""}>{m.duty || "待填分工"}</span></> : <span>空位</span>}
                  {owner && m && m.role !== "owner" && (
                    <button type="button" className="tm-x" aria-label={`移出 ${m.label}`} disabled={busy}
                      onClick={() => act({ action: "project.remove_member", project_id: project.id, account: m.account }, `已移出 ${m.label}`, project.id)}>×</button>
                  )}
                </div>
              );
            })}
            <svg viewBox={`0 0 ${W} ${H}`} className="tm-desks" aria-hidden>
              {TE.map(([a, b], k) => <line key={k} x1={TP[a].x} y1={TP[a].y} x2={TP[b].x} y2={TP[b].y} />)}
              <text x={TG.x} y={TG.y + 8} textAnchor="middle">{team.members.length}/{SEATS_PER_GROUP}</text>
            </svg>
          </div>
          {team.scenario && <div className="tm-scen"><em>项目情景</em>{team.scenario}</div>}
          {!owner && me && (
            <div className="tm-sec tm-duty">
              <div className="tm-h">我的分工 <small>组长 {ownerLabel || "—"} 维护题目和组员；你的分工自己填</small></div>
              <div className="tm-duty-row">
                <input value={duty} onChange={(e) => setDuty(e.target.value)} maxLength={16} placeholder="例如：用户访谈" className="tm-in" aria-label="我的分工" />
                <button type="button" className="tm-go" disabled={busy || duty.trim() === me.duty} onClick={() => act({ action: "project.set_duty", project_id: project.id, duty: duty.trim() }, "分工已保存，组内显示为姓氏加 *", project.id)}>保存</button>
              </div>
              <div className="tm-hints">{DUTY_HINTS.map((h) => <button key={h} type="button" onClick={() => setDuty(h)}>{h}</button>)}</div>
              <p className="tm-p">填好分工后，组内座位上显示“张*”这样的姓氏，不再显示学号；分工只用来区分每个人的贡献，不计分。</p>
              <button type="button" className="tm-ghost" disabled={busy}
                onClick={() => { if (window.confirm(`确定退出${project.group_no ? `第 ${project.group_no} 组` : "本组"}「${project.name}」？退出后可以重新选组。`)) act({ action: "project.leave", project_id: project.id }, "已退出本组，可以重新选组", ""); }}>退出本组</button>
            </div>
          )}
          {owner && (
            <div className="tm-cols">
              <div className="tm-sec">
                <div className="tm-h">组员 <small>{team.members.length}/{SEATS_PER_GROUP} 人</small></div>
                <p className="tm-p">组员自己在“我的小组”里选第 {project.group_no} 组、身份选“组员”加入，分工由组员自己填。座位上点 × 可以移出不是本组的人。</p>
                {team.members.length <= 1 && (
                  <button type="button" className="tm-ghost" disabled={busy}
                    onClick={() => { if (window.confirm(`让出第 ${project.group_no} 组？项目「${project.name}」和资料都保留，之后可以重新选组。`)) act({ action: "project.leave", project_id: project.id }, "已让出组号，可以重新选组", project.id); }}>让出组号，重新选组</button>
                )}
              </div>
              <div className="tm-sec">
                <div className="tm-h">题目、情景与组号</div>
                <input value={name} onChange={(e) => edit(setName)(e.target.value)} className="tm-in" aria-label="项目题目" />
                <textarea value={scen} onChange={(e) => edit(setScen)(e.target.value)} placeholder="项目情景：谁、在什么场景、遇到什么问题" className="tm-in tm-ta" maxLength={400} aria-label="项目情景" />
                {!scen.trim() && Recos}
                {GroupPicker}
                {(() => {
                  const same = name.trim() === project.name && gno === project.group_no && scen.trim() === (team.scenario || "");
                  const why = !name.trim() ? "请先填写题目" : !gno ? "请先选一个组号" : same ? "内容没有改动" : "";
                  return (
                    <div className="tm-save">
                      <button type="button" className="tm-go" disabled={busy || !!why} title={why || "保存题目、情景和组号"}
                        onClick={async () => {
                          setSaveNote(null);
                          const ok = await act({ action: "project.update", project_id: project.id, name: name.trim(), group_no: gno, scenario: scen.trim() }, "已保存题目、情景和组号", project.id, () => { dirty.current = false; });
                          setSaveNote(ok ? { ok: true, text: "✓ 已保存，全站同步更新" } : { ok: false, text: "✗ 没保存成功，原因见下方提示" });
                        }}>{busy ? "保存中…" : "保存"}</button>
                      {saveNote ? <span className={saveNote.ok ? "ok" : "bad"}>{saveNote.text}</span> : why && why !== "内容没有改动" ? <span role="status" style={{ color: "#B45309", fontWeight: 700 }}>⚠ {why}{why === "请先选一个组号" ? "（点上面标“空”的组号）" : ""}</span> : null}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}
        </>
      )}
      {msg && <div className={"tm-msg" + (msg.startsWith("✓") ? " ok" : "")}>{msg}</div>}
      {children}
      <style dangerouslySetInnerHTML={{ __html: `
        .tm{border-radius:22px;padding:22px 24px;margin-bottom:16px;display:grid;gap:16px}
        .tm-sec{display:grid;gap:10px;align-content:start}
        .tm-h{font-size:17px;font-weight:800;color:var(--ink)}.tm-h small{font-size:13.5px;font-weight:500;color:var(--mut);margin-left:8px}
        .tm-p{font-size:14.5px;color:var(--mut);line-height:1.7;margin:0}
        .tm-in{height:44px;border-radius:12px;border:1px solid var(--line);background:var(--card2);color:var(--ink);padding:0 14px;font:inherit;font-size:15px;width:100%}
        .tm-groups{display:grid;grid-template-columns:repeat(8,1fr);gap:8px}
        .tm-g{height:58px;border-radius:12px;border:1px solid var(--line);background:var(--card2);color:var(--ink);cursor:pointer;display:grid;place-items:center;align-content:center;gap:2px;font:inherit}
        .tm-g b{font-family:Consolas,monospace;font-size:20px}.tm-g span{font-size:12px;color:var(--mut)}
        .tm-g.on{background:var(--pill);border-color:transparent;color:#fff}.tm-g.on span{color:#fff}
        .tm-g.off{opacity:.38;cursor:not-allowed}
        .tm-go,.tm-ghost{height:46px;border-radius:12px;border:0;font:inherit;font-weight:700;font-size:15.5px;cursor:pointer;padding:0 22px;justify-self:start}
        .tm-go{background:var(--pill);color:#fff}.tm-ghost{background:var(--card2);color:var(--ink);border:1px solid var(--line)}
        .tm-go:disabled,.tm-ghost:disabled{opacity:.45;cursor:not-allowed}
        .tm-save{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.tm-save span{font-size:14px;font-weight:600;color:#4A5670}.tm-save .ok{color:#15803D}.tm-save .bad{color:#B91C1C}
        .tm-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
        .tm-no{font-family:Consolas,monospace;font-weight:800;font-size:15px;padding:4px 12px;border-radius:999px;background:rgba(56,214,255,.16);color:#0E7490;border:1px solid rgba(56,214,255,.4)}
        .tm-name{font-size:20px;color:var(--ink)}
        .tm-role{font-size:13.5px;padding:3px 10px;border-radius:999px;border:1px solid var(--line);color:var(--mut)}
        .tm-role.lead{color:#B45309;border-color:rgba(255,209,138,.5);background:rgba(255,184,107,.12)}
        .tm-tri{position:relative;max-width:560px;width:100%;aspect-ratio:560/340;margin:0 auto}
        .tm-desks{position:absolute;inset:0;width:100%;height:100%}
        .tm-desks line{stroke:rgba(139,123,255,.55);stroke-width:16;stroke-linecap:round}
        .tm-desks text{fill:var(--mut);font-family:Consolas,monospace;font-size:22px}
        .tm-seat{position:absolute;z-index:1;transform:translate(-50%,-50%);width:96px;height:50px;border-radius:14px;border:1.5px dashed var(--line);display:grid;place-items:center;align-content:center;text-align:center;font-size:12.5px;color:var(--mut);background:rgba(255,255,255,.03)}
        .tm-seat b{font-family:Consolas,monospace;font-size:14.5px;color:var(--ink)}
        .tm-seat.full{border-style:solid;background:var(--card2)}
        .tm-seat.lead{border-color:#FFD18A;box-shadow:0 0 0 3px rgba(255,209,138,.15)}
        .tm-x{position:absolute;top:-8px;right:-8px;width:24px;height:24px;border-radius:50%;border:0;background:#E5484D;color:#fff;cursor:pointer;font-size:15px;line-height:24px}
        .tm-cols{display:grid;grid-template-columns:1fr 1fr;gap:24px}
        .tm-free{display:flex;flex-wrap:wrap;gap:8px;max-height:150px;overflow:auto}
        .tm-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:var(--card2);font-family:Consolas,monospace;font-size:14px;cursor:pointer;color:var(--ink)}
        .tm-chip.on{border-color:#0891B2;background:rgba(56,214,255,.16)}
        .tm-chip input{accent-color:#0891B2}
        .tm-warn{font-size:14.5px;line-height:1.6;padding:10px 14px;border-radius:12px;color:#B45309;background:rgba(255,184,107,.1);border:1px solid rgba(255,184,107,.4)}
        .tm-ta{height:auto;min-height:76px;padding:10px 14px;line-height:1.6;resize:vertical}
        .tm-reco{display:grid;gap:8px;padding:12px;border-radius:14px;background:rgba(139,123,255,.08);border:1px dashed rgba(139,123,255,.45)}
        .tm-reco-h{display:flex;justify-content:space-between;align-items:center;font-size:14px;color:#4338CA;font-weight:700}
        .tm-reco-h button{border:1px solid var(--line);background:var(--card2);color:var(--ink);border-radius:999px;padding:3px 12px;cursor:pointer;font:inherit;font-size:13px}
        .tm-reco-i{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;text-align:left;padding:8px 12px;border-radius:12px;border:1px solid var(--line);background:var(--card2);color:var(--ink);cursor:pointer;font:inherit}
        .tm-reco-i:hover{border-color:#0891B2}
        .tm-reco-i em{grid-row:span 2;font-style:normal;font-size:12.5px;font-weight:800;align-self:start;padding:2px 8px;border-radius:8px;background:rgba(56,214,255,.16);color:#0E7490}
        .tm-reco-i b{font-size:14.5px}.tm-reco-i span{font-size:13px;color:var(--mut);line-height:1.5}
        .tm-scen{font-size:14.5px;line-height:1.7;color:var(--ink);padding:10px 14px;border-radius:12px;background:rgba(56,214,255,.07);border:1px solid rgba(56,214,255,.3)}
        .tm-scen em{font-style:normal;font-weight:800;color:#0E7490;margin-right:10px}
        .tm-duty-row{display:flex;gap:10px}.tm-duty-row .tm-in{flex:1}
        .tm-hints{display:flex;flex-wrap:wrap;gap:6px}
        .tm-hints button{border:1px solid var(--line);background:var(--card2);color:var(--mut);border-radius:999px;padding:4px 12px;cursor:pointer;font:inherit;font-size:13px}
        .tm-hints button:hover{color:var(--ink);border-color:#0891B2}
        .tm-seat span.duty{color:#B45309}
        .tm-ident{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .tm-id{display:grid;gap:4px;text-align:left;padding:12px 16px;border-radius:14px;border:1.5px solid var(--line);background:var(--card2);color:var(--ink);cursor:pointer;font:inherit}
        .tm-id b{font-size:16.5px}.tm-id span{font-size:13.5px;color:var(--mut);line-height:1.5}
        .tm-id.on{border-color:#0891B2;background:rgba(56,214,255,.14)}
        .tm-jgs{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
        .tm-jg{display:grid;gap:3px;align-content:start;text-align:left;min-height:84px;padding:10px 12px;border-radius:12px;border:1.5px solid var(--line);background:var(--card2);color:var(--ink);cursor:pointer;font:inherit}
        .tm-jg b{font-size:15.5px}.tm-jg span{font-size:12.5px;color:var(--mut);line-height:1.45}
        .tm-jg .nm{color:var(--ink);font-weight:700;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .tm-jg.on{border-color:transparent;background:var(--pill);color:#fff}.tm-jg.on span{color:#fff}
        .tm-jg.off{opacity:.42;cursor:not-allowed}
        .tm-msg{font-size:14.5px;color:#DC2626}.tm-msg.ok{color:#15803D}
        @media (max-width:900px){.tm-cols{grid-template-columns:1fr}.tm-groups{grid-template-columns:repeat(4,1fr)}.tm-jgs{grid-template-columns:repeat(2,1fr)}}
      ` }} />
    </div>
  );
}
