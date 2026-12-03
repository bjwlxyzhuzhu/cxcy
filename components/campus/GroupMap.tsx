"use client";
// 课堂分组图（俯视）：8 个小组，每组 3 张双人长条桌拼成三角形、6 个座位。
// 名牌写“第 N 组 · 项目名”，三角形中间是 8 步进度环。只显示席位号和虚拟头像，不显示姓名。
import type { CampusTeam } from "./Campus3D";
type SeatInfo = { seat: number; avatar: number; online: boolean };
const AV = ["🐼", "🐯", "🦊", "🐰", "🐻", "🐶", "🐱", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🦆", "🦉", "🦅", "🦄", "🐝"];
const GROUPS = 8;
// 三角形三个顶点与重心（单组画布 240×236）
const P = [{ x: 120, y: 38 }, { x: 36, y: 184 }, { x: 204, y: 184 }];
const G = { x: 120, y: (38 + 184 + 184) / 3 };
const EDGES: [number, number][] = [[0, 1], [1, 2], [2, 0]];

/** 每张桌子两个座位，坐在三角形外侧 */
const SEAT_XY = EDGES.flatMap(([a, b]) => [0.3, 0.7].map((t) => {
  const x = P[a].x + (P[b].x - P[a].x) * t, y = P[a].y + (P[b].y - P[a].y) * t;
  const dx = x - G.x, dy = y - G.y, l = Math.hypot(dx, dy);
  return { x: x + (dx / l) * 24, y: y + (dy / l) * 24 };
}));

export default function GroupMap({ teams, seats, selected, onPick }: { teams: CampusTeam[]; seats: SeatInfo[]; selected: string | null; onPick: (id: string | null) => void }) {
  const bySeat = new Map(seats.map((s) => [s.seat, s]));
  // 有组号的放到对应位置；没填组号的依次补空位
  const slots: (CampusTeam | null)[] = Array(GROUPS).fill(null);
  const rest: CampusTeam[] = [];
  for (const t of teams) {
    const g = t.group_no;
    if (g && g >= 1 && g <= GROUPS && !slots[g - 1]) slots[g - 1] = t; else rest.push(t);
  }
  for (const t of rest) { const i = slots.indexOf(null); if (i >= 0) slots[i] = t; }
  // 分组进度：几组认领了组号、多少人已进组、还有几组没定组号
  const claimed = teams.filter((t) => t.group_no).length;
  const inGroup = teams.reduce((n, t) => n + t.seats.length, 0);
  const noNo = teams.length - claimed;
  const full = teams.filter((t) => t.seats.length >= 6).length;
  return (
    <div className="gm">
      <div className="gm-sum" aria-label="分组进度">
        <div><span>已认领组号</span><b>{claimed}<small>/{GROUPS}</small></b><em style={{ ["--w" as string]: `${(claimed / GROUPS) * 100}%` }} /></div>
        <div><span>已进组人数</span><b>{inGroup}<small>/{seats.length}</small></b><em style={{ ["--w" as string]: `${seats.length ? (inGroup / seats.length) * 100 : 0}%` }} /></div>
        <div><span>满 6 人的组</span><b>{full}<small>/{GROUPS}</small></b><em style={{ ["--w" as string]: `${(full / GROUPS) * 100}%` }} /></div>
        {noNo > 0 && <div className="warn"><span>未定组号</span><b>{noNo}<small> 组</small></b><p>提醒组长在“我的项目”选组号</p></div>}
      </div>
      <div className="gm-front">讲 台 · 大 屏</div>
      <div className="gm-grid">
        {slots.map((t, i) => {
          const done = t?.done || 0;
          const C = 2 * Math.PI * 26;
          return (
            <button key={i} type="button" disabled={!t} onClick={() => t && onPick(selected === t.id ? null : t.id)}
              className={"gm-cell" + (t ? "" : " empty") + (t && selected === t.id ? " on" : "") + (t?.blockers ? " warn" : "")}
              aria-label={t ? `${t.group_no ? `第 ${t.group_no} 组` : "未定组号"} ${t.name}，完成 ${done} / 8 步` : `第 ${i + 1} 组，还没组建`}>
              <div className="gm-tag">
                <b className={t && !t.group_no ? "dim" : ""}>{t && !t.group_no ? "未定组号" : `第 ${t?.group_no || i + 1} 组`}</b>
                <span>{t ? t.name : "待组建"}</span>
              </div>
              <svg viewBox="0 0 240 236" className="gm-svg" aria-hidden>
                {EDGES.map(([a, b], k) => (
                  <line key={k} x1={P[a].x} y1={P[a].y} x2={P[b].x} y2={P[b].y} className="gm-desk" />
                ))}
                {/* 中间：8 步进度环 */}
                <circle cx={G.x} cy={G.y} r={26} className="gm-ring0" />
                {t && <circle cx={G.x} cy={G.y} r={26} className="gm-ring" strokeDasharray={`${(done / 8) * C} ${C}`} transform={`rotate(-90 ${G.x} ${G.y})`} />}
                <text x={G.x} y={G.y + 6} textAnchor="middle" className="gm-num">{t ? `${done}/8` : "—"}</text>
                {SEAT_XY.map((p, k) => {
                  const sn = t?.seats[k];
                  const info = sn ? bySeat.get(sn) : undefined;
                  return (
                    <g key={k} opacity={sn ? (info?.online ? 1 : 0.45) : 1}>
                      <circle cx={p.x} cy={p.y} r={17} className={sn ? "gm-seat full" : "gm-seat"} />
                      {sn ? <text x={p.x} y={p.y + 7} textAnchor="middle" fontSize="19">{AV[(info?.avatar ?? sn) % AV.length]}</text> : null}
                    </g>
                  );
                })}
                {t?.blockers ? <text x={214} y={36} textAnchor="end" className="gm-warn">⚠ {t.blockers}</text> : null}
              </svg>
              <div className="gm-foot">{t ? (t.pdca ? `PDCA 第 ${t.pdca.round} 轮 · ${t.pdca.phase === "done" ? "完成" : t.pdca.phase.toUpperCase()}` : `${t.seats.length} 人 · 在线 ${t.online}`) : "等组长认领"}</div>
            </button>
          );
        })}
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .gm{padding:16px 18px 18px}
        .gm-sum{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
        .gm-sum>div{position:relative;padding:10px 14px 14px;border-radius:14px;background:var(--card2);border:1px solid var(--line);overflow:hidden}
        .gm-sum span{display:block;font-size:12.5px;color:var(--mut)}
        .gm-sum b{font-family:Consolas,monospace;font-size:24px;color:var(--ink)}.gm-sum small{font-size:14px;color:var(--mut)}
        .gm-sum em{position:absolute;left:0;bottom:0;height:4px;width:var(--w);background:linear-gradient(90deg,#8B7BFF,#38D6FF)}
        .gm-sum .warn{border-color:rgba(255,178,122,.5)}.gm-sum .warn b{color:#FFB27A}.gm-sum p{margin:0;font-size:12px;color:var(--mut)}
        .gm-front{margin:0 auto 14px;width:46%;text-align:center;padding:8px 0;border-radius:10px;font-size:14px;letter-spacing:.5em;color:var(--mut);border:1px dashed var(--line)}
        .gm-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
        .gm-cell{position:relative;border-radius:18px;border:1px solid var(--line);background:rgba(255,255,255,.04);padding:12px 10px 10px;cursor:pointer;color:var(--ink);font:inherit;text-align:center;transition:border-color .2s,transform .2s,background .2s}
        .gm-cell:hover:not(:disabled){border-color:rgba(56,214,255,.6);transform:translateY(-2px)}
        .gm-cell.on{border-color:#38D6FF;background:rgba(56,214,255,.10);box-shadow:0 0 0 3px rgba(56,214,255,.18)}
        .gm-cell.warn{border-color:rgba(255,155,90,.55)}
        .gm-cell.empty{cursor:default;opacity:.55;border-style:dashed}
        .gm-tag{display:grid;gap:2px}
        .gm-tag b{font-family:Consolas,monospace;font-size:15px;color:#7FE3FF;letter-spacing:.04em}.gm-tag b.dim{color:#FFB27A}
        .gm-tag span{font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .gm-svg{width:100%;height:auto;max-height:200px;display:block;margin:2px auto 0}
        .gm-desk{stroke:rgba(139,123,255,.55);stroke-width:13;stroke-linecap:round}
        .gm-seat{fill:rgba(255,255,255,.04);stroke:var(--line);stroke-width:1.5;stroke-dasharray:4 3}
        .gm-seat.full{fill:rgba(255,255,255,.12);stroke:rgba(255,255,255,.35);stroke-dasharray:none}
        .gm-ring0{fill:rgba(10,12,40,.6);stroke:rgba(255,255,255,.12);stroke-width:6}
        .gm-ring{fill:none;stroke:#38D6FF;stroke-width:6;stroke-linecap:round}
        .gm-num{fill:var(--ink);font-family:Consolas,monospace;font-size:17px;font-weight:700}
        .gm-warn{fill:#FFB27A;font-size:16px;font-weight:700}
        .gm-foot{font-size:13px;color:var(--mut);margin-top:2px}
        @media (max-width:1100px){.gm-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
      ` }} />
    </div>
  );
}
