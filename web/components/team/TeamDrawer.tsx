"use client";
// 小组面板：学生自己当组长（定题目 + 选组号），按学号挑组员；组员只读看到“第 N 组 · 组长学号”。
// 只显示学号，不显示姓名。
import { useCallback, useEffect, useState } from "react";
import { api } from "@/components/arena/ui";
export type TeamProject = { id: string; name: string; role: string; members: number; group_no: number | null };

type Team = { taken: { group_no: number; name: string }[]; members: { account: string; role: string }[]; free: string[] };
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
  const [pick, setPick] = useState<string[]>([]);
  const [manual, setManual] = useState("");
  const owner = project?.role === "owner";
  const load = useCallback(async () => {
    try { setTeam(await api<Team>(`/api/ontology/team${project ? `?project_id=${project.id}` : ""}`)); }
    catch (e) { setMsg("✗ " + (e as Error).message); }
  }, [project]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setName(project?.name || ""); setGno(project?.group_no || 0); setPick([]); }, [project]);
  const act = async (body: Record<string, unknown>, ok: string, nextPid?: string) => {
    setBusy(true); setMsg("");
    try { const r = await api<{ id?: string }>("/api/ontology/action", { body }); setMsg("✓ " + ok); await onChanged(nextPid ?? r?.id); await load(); return true; }
    catch (e) { setMsg("✗ " + (e as Error).message); return false; }
    finally { setBusy(false); }
  };
  const addMany = async () => {
    const list = [...pick, ...manual.split(/[\s,，、]+/).map((s) => s.trim()).filter(Boolean)];
    setBusy(true); setMsg("");
    const fail: string[] = [];
    for (const account of list) {
      try { await api("/api/ontology/action", { body: { action: "project.add_member", project_id: project!.id, account } }); }
      catch (e) { fail.push((e as Error).message); }
    }
    setBusy(false); setPick([]); setManual("");
    setMsg(fail.length ? "✗ " + fail.join("；") : `✓ 已加入 ${list.length} 位组员`);
    await onChanged(project!.id); await load();
  };
  const takenBy = (n: number) => team.taken.find((t) => t.group_no === n && n !== project?.group_no);
  const ownerAcc = team.members.find((m) => m.role === "owner")?.account;
  const room = SEATS_PER_GROUP - team.members.length;
  // 8 个组号做成一排“桌位”：占用的变暗，自己的高亮
  const GroupPicker = (
    <div className="tm-groups" role="radiogroup" aria-label="选择组号">
      {GROUPS.map((n) => {
        const t = takenBy(n);
        const mineNo = n === gno;
        return (
          <button key={n} type="button" role="radio" aria-checked={mineNo} disabled={!!t} title={t ? `已被「${t.name}」占用` : `第 ${n} 组`}
            className={"tm-g" + (mineNo ? " on" : "") + (t ? " off" : "")} onClick={() => setGno(n)}>
            <b>{n}</b><span>{t ? "已占" : mineNo ? "本组" : "空"}</span>
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="glass tm">
      {/* 没有项目：自己当组长 */}
      {!project && (
        <div className="tm-sec">
          <div className="tm-h">我来当组长</div>
          <p className="tm-p">定一个题目、选一个组号（全班 8 组，每组 6 人），新建后你就是本组的团队负责人，再按学号把组员拉进来。已被别人邀请的同学，等组长把你加进去即可。</p>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="本组项目题目，例如：猕猴桃产销助手" className="tm-in" />
          {GroupPicker}
          <button type="button" className="tm-go" disabled={busy || !name.trim() || !gno} onClick={() => act({ action: "project.create", name: name.trim(), group_no: gno }, `已成为第 ${gno} 组组长`)}>
            {gno ? `成为第 ${gno} 组组长` : "先选组号"}
          </button>
        </div>
      )}
      {project && (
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
                  {m ? <><b>{m.account}</b><span>{m.role === "owner" ? "组长" : "组员"}</span></> : <span>空位</span>}
                  {owner && m && m.role !== "owner" && (
                    <button type="button" className="tm-x" aria-label={`移出 ${m.account}`} disabled={busy}
                      onClick={() => act({ action: "project.remove_member", project_id: project.id, account: m.account }, `已移出 ${m.account}`, project.id)}>×</button>
                  )}
                </div>
              );
            })}
            <svg viewBox={`0 0 ${W} ${H}`} className="tm-desks" aria-hidden>
              {TE.map(([a, b], k) => <line key={k} x1={TP[a].x} y1={TP[a].y} x2={TP[b].x} y2={TP[b].y} />)}
              <text x={TG.x} y={TG.y + 8} textAnchor="middle">{team.members.length}/{SEATS_PER_GROUP}</text>
            </svg>
          </div>
          {owner && !project.group_no && <div className="tm-warn">还没选组号：在下面“题目与组号”里选一个 1–8 的组号并保存，老师大屏才会显示“第 N 组 · {project.name}”。</div>}
          {!owner && <p className="tm-p" style={{ textAlign: "center" }}>组长学号 {ownerAcc || "—"}；题目和组员由组长维护。</p>}
          {owner && (
            <div className="tm-cols">
              <div className="tm-sec">
                <div className="tm-h">挑组员 <small>还空 {Math.max(0, room)} 个座位</small></div>
                {team.free.length === 0 ? <p className="tm-p">本班暂时没有未分组的同学，可以直接填学号。</p> : (
                  <div className="tm-free">
                    {team.free.map((a) => {
                      const on = pick.includes(a);
                      return (
                        <label key={a} className={"tm-chip" + (on ? " on" : "")}>
                          <input type="checkbox" checked={on} disabled={!on && pick.length >= room} onChange={() => setPick(on ? pick.filter((x) => x !== a) : [...pick, a])} />{a}
                        </label>
                      );
                    })}
                  </div>
                )}
                <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="或直接填学号，多个用逗号隔开" className="tm-in" />
                <button type="button" className="tm-go" disabled={busy || (!pick.length && !manual.trim())} onClick={addMany}>加入本组</button>
              </div>
              <div className="tm-sec">
                <div className="tm-h">题目与组号</div>
                <input value={name} onChange={(e) => setName(e.target.value)} className="tm-in" aria-label="项目题目" />
                {GroupPicker}
                <button type="button" className="tm-ghost" disabled={busy || !name.trim() || !gno || (name.trim() === project.name && gno === project.group_no)}
                  onClick={() => act({ action: "project.update", project_id: project.id, name: name.trim(), group_no: gno }, "已保存题目和组号", project.id)}>保存</button>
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
        .tm-head{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
        .tm-no{font-family:Consolas,monospace;font-weight:800;font-size:15px;padding:4px 12px;border-radius:999px;background:rgba(56,214,255,.16);color:#7FE3FF;border:1px solid rgba(56,214,255,.4)}
        .tm-name{font-size:20px;color:var(--ink)}
        .tm-role{font-size:13.5px;padding:3px 10px;border-radius:999px;border:1px solid var(--line);color:var(--mut)}
        .tm-role.lead{color:#FFD18A;border-color:rgba(255,209,138,.5);background:rgba(255,184,107,.12)}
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
        .tm-chip.on{border-color:#38D6FF;background:rgba(56,214,255,.16)}
        .tm-chip input{accent-color:#38D6FF}
        .tm-warn{font-size:14.5px;line-height:1.6;padding:10px 14px;border-radius:12px;color:#FFD18A;background:rgba(255,184,107,.1);border:1px solid rgba(255,184,107,.4)}
        .tm-msg{font-size:14.5px;color:#FF9B9B}.tm-msg.ok{color:#7EE2A8}
        @media (max-width:900px){.tm-cols{grid-template-columns:1fr}.tm-groups{grid-template-columns:repeat(4,1fr)}}
      ` }} />
    </div>
  );
}
