/* eslint-disable */
// 真相工厂 · 联机引擎：分组房间、对局推进、实时统计。只在内存里，重启即清空；学习记录由 onRound 交给数据库。
// 房间按“班级 + 组号”区分，两个班同时上课互不影响。规则在 sim.js，题库在 data.js。
const crypto = require("node:crypto");
const Sim = require("./sim.js"), D = require("./data.js");
const MAX_USERS = 300, enc = new TextEncoder();

function createEngine({ onRound }) {
  const rooms = new Map(), users = new Map();
  let rec = [], timer = null, beat = 0;
  const put = (u, d) => { if (u.res) u.res("data:" + JSON.stringify(d) + "\n\n"); };
  const lobby = (r) => {
    const seats = {}; r.u.forEach((u) => { if (u.role) seats[u.role] = u.name; });
    r.u.forEach((u) => put(u, { room: { g: r.g, seats, case: r.case, me: u.role, playing: !!r.sim } }));
  };
  const drop = (u) => { const f = u.end; u.res = null; u.end = null; if (f) f(); };
  function leave(u) {
    const r = u.r; drop(u); users.delete(u.tok); r.u.delete(u);
    if (r.sim && u.seat >= 0) { const p = r.sim.P[u.seat]; p.human = false; p.panel = 0; if (p.q) p.q.bt = 2; save(r, [u]); }
    lobby(r);
  }
  // 每个人每局只存一次：打完时存；中途离开的人在离开时存（不算赢）
  function save(r, list) {
    const end = r.sim.S.phase === "end";
    for (const u of list) {
      if (u.seat < 0 || !u.qs.length || u.saved) continue;
      u.saved = true;
      const st = r.sim.P[u.seat].stat, w = !!r.sim.snap().win, win = end && (u.role === "chaser" ? !w : w);
      try { onRound({ uid: u.uid, cls: r.cls, group: r.g, role: u.role, caseId: r.case, win, crack: u.role === "chaser" ? 0 : st.crack, save: st.save, qs: u.qs }); }
      catch (e) { console.error("[truth-factory] 学习记录没有存上", e); }
    }
  }
  function start(r) {
    if (r.sim) return;
    const seats = D.ORDER.map((k) => { const u = [...r.u].find((x) => x.role === k); return { role: k, human: !!u, name: u ? u.name : D.ROLES[k].n }; });
    if (!seats.some((s) => s.human)) return;
    r.sim = Sim.create({ caseId: r.case, diff: 1, seats }); r.n = 0; r.logn = 0; r.over = 0;
    r.u.forEach((u) => { u.seat = D.ORDER.indexOf(u.role); u.qs = []; u.saved = false; if (u.seat >= 0) put(u, { go: u.seat }); });
  }
  function tick() {
    const now = Date.now();
    for (const [k, r] of rooms) {
      if (!r.u.size) { rooms.delete(k); continue; }
      if (!r.sim) continue;
      const s = r.sim; if (s.S.phase !== "end") s.step(1 / 30); r.n++;
      while (r.logn < s.log.length) {
        const l = s.log[r.logn++], u = [...r.u].find((x) => x.seat === l.i);
        if (!u) continue;
        u.qs.push({ id: l.id, c: l.c, ok: l.ok, e: l.e }); put(u, { qs: u.qs });
        rec.push({ w: u.uid, cls: r.cls, id: l.id, ok: l.ok ? 1 : 0, e: l.e }); if (rec.length > 20000) rec.shift();
      }
      const end = s.S.phase === "end";
      if (r.n % 2 === 0 || end) { const d = "data:" + JSON.stringify({ s: s.snap() }) + "\n\n"; r.u.forEach((u) => { if (u.seat >= 0 && u.res) u.res(d, true); }); }
      if (end && r.over === 0) save(r, [...r.u]);
      if (end && ++r.over > 30) { r.sim = null; r.over = 0; r.u.forEach((u) => { u.seat = -1; }); lobby(r); }
    }
    for (const u of [...users.values()]) if (!u.res && now - u.lost > 25000) leave(u);
    if (now - beat > 15000) { beat = now; users.forEach((u) => u.res && u.res(":\n\n")); }
    if (!users.size && !rooms.size) { clearInterval(timer); timer = null; } // 没人玩时不占处理器
  }
  const run = () => { if (!timer) { beat = Date.now(); timer = setInterval(tick, 1000 / 30); if (timer.unref) timer.unref(); } };

  return {
    join({ uid, name, cls, group }) {
      const g = Math.max(1, Math.min(30, group | 0)), key = cls + "|" + g;
      for (const x of [...users.values()]) if (x.uid === uid) { put(x, { gone: 1 }); leave(x); } // 同一账号只保留最新一处
      let r = rooms.get(key);
      if (r && r.u.size >= 5) return { err: "这个小组已经有五个人了" };
      if (users.size >= MAX_USERS) return { err: "人数已满" };
      if (!r) { r = { g, cls, u: new Set(), case: "gd", sim: null, n: 0, logn: 0, over: 0 }; rooms.set(key, r); }
      const u = { tok: crypto.randomBytes(16).toString("hex"), uid, name, role: null, seat: -1, r, res: null, end: null, lost: Date.now(), qs: [], saved: false };
      users.set(u.tok, u); r.u.add(u); run();
      return { tok: u.tok };
    },
    /** 只有本人能用自己的凭证 */
    user(tok, uid) { const u = users.get(tok); return u && (uid === undefined || u.uid === uid) ? u : null; },
    stream(u) {
      let ctl, me;
      return new ReadableStream({
        start(c) {
          ctl = c; drop(u);
          me = (t, skip) => { try { if (skip && ctl.desiredSize !== null && ctl.desiredSize < -40) return; ctl.enqueue(enc.encode(t)); } catch { if (u.res === me) { u.res = null; u.end = null; u.lost = Date.now(); } } };
          u.res = me; u.lost = 0; u.end = () => { try { ctl.close(); } catch {} };
          lobby(u.r); if (u.r.sim && u.seat >= 0) put(u, { go: u.seat });
        },
        cancel() { if (u.res === me) { u.res = null; u.end = null; u.lost = Date.now(); if (u.r.sim && u.seat >= 0) u.r.sim.input(u.seat, {}); } },
      });
    },
    input(u, d) { const r = u.r; if (r.sim && u.seat >= 0) r.sim.input(u.seat, { x: +d.x || 0, y: +d.y || 0, a: d.a, s: d.s }); },
    leave,
    act(u, d) {
      const r = u.r;
      if (d.k === "role" && !r.sim && Object.hasOwn(D.ROLES, d.r) && ![...r.u].some((x) => x !== u && x.role === d.r)) { u.role = d.r; lobby(r); }
      else if (d.k === "case" && !r.sim && D.CASES.some((c) => c.id === d.c)) { r.case = d.c; lobby(r); }
      else if (d.k === "start" && u.role) start(r);
      else if (r.sim && u.seat >= 0) {
        if (d.k === "answer") r.sim.answer(u.seat, Math.max(-1, Math.min(2, d.c | 0)));
        else if (d.k === "place") r.sim.place(u.seat, d.id === null ? null : d.id | 0, d.s | 0);
        else if (d.k === "close") r.sim.P[u.seat].panel = 0;
      }
    },
    /** 大屏：某个班各组进度与四类错误人数，不含姓名 */
    board(cls) {
      const l = rec.filter((x) => x.cls === cls), g = [...rooms.values()].filter((r) => r.cls === cls && r.u.size).sort((a, b) => a.g - b.g).map((r) => {
        const m = r.sim ? r.sim.S.m.filter((x) => x.done).length : 0, gate = r.sim && r.sim.S.phase === "gate";
        return { g: r.g, p: r.sim ? 1 : 0, m, gate: gate ? 1 : 0, st: r.sim ? (gate ? "在开门" : "证据 " + m + "/5") : r.u.size + " 人在准备" };
      });
      const e = [0, 1, 2, 3].map((i) => {
        const q = l.filter((x) => x.e === i), bad = q.filter((x) => !x.ok), c = {}; bad.forEach((x) => { c[x.id] = (c[x.id] || 0) + 1; });
        return { n: new Set(q.map((x) => x.w)).size, w: new Set(bad.map((x) => x.w)).size, id: (Object.entries(c).sort((a, b) => b[1] - a[1])[0] || [])[0] };
      });
      return { cls, e, n: new Set(l.map((x) => x.w)).size, g };
    },
    /** 现在有人的班级，按人数从多到少 */
    active() { const m = new Map(); rooms.forEach((r) => m.set(r.cls, (m.get(r.cls) || 0) + r.u.size)); return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]); },
    reset(cls) { rec = rec.filter((x) => x.cls !== cls); },
    /** 单机局：对错由服务器按题库重算，不采信浏览器上报的对错 */
    grade(list) {
      if (!Array.isArray(list)) return [];
      return list.slice(0, 60).flatMap((x) => { const q = Array.isArray(x) && typeof x[0] === "string" && Object.hasOwn(D.QMAP, x[0]) ? D.QMAP[x[0]] : null; if (!q) return []; const c = Math.max(-1, Math.min(2, x[1] | 0)); return [{ id: x[0], c, ok: c === q.a, e: q.e }]; });
    },
    roles: Object.keys(D.ROLES), cases: D.CASES.map((c) => c.id),
  };
}
module.exports = { createEngine };
