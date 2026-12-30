// 《真相工厂》单测（临时库）：两班同组号互不影响、同账号只留一处、单机局重算对错、记录入库与班级权限、网页题库与服务端一致
// 运行：node --test scripts/test-truth-factory.mts
import "./_node-hooks.mjs";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = path.join(os.tmpdir(), `tf-test-${Date.now()}.db`);
process.env.DATABASE_URL = "file:" + tmp;
const { sqlite } = await import("../lib/db.ts");
const { createUser } = await import("../lib/auth.ts");
const { engine, pickClass, saveRound, summary, whoami } = await import("../lib/truth-factory/store.ts");
const c = sqlite(), E = engine();
const mk = (account: string, klass: string | null, role = "student") => createUser({ account, password: "test1234", name: account + "名", class: klass, role: role as "student" });
const A1 = mk("A1", "一班"), A2 = mk("A2", "一班"), B1 = mk("B1", "二班"), T1 = mk("T1", null, "teacher"), T0 = mk("T0", null, "teacher");
c.prepare("insert into class_teachers (class, teacher_id) values (?, ?)").run("一班", T1);
const me = (id: string, a: string) => whoami(c, id, a);
after(() => { for (const id of [A1, A2, B1]) for (;;) { const t = toks.get(id); const u = t && E.user(t); if (!u) break; E.leave(u); } for (const f of ["", "-wal", "-shm"]) fs.rmSync(tmp + f, { force: true }); });
const toks = new Map<string, string>();
const join = (uid: string, cls: string, group = 1) => { const r = E.join({ uid, name: uid, cls, group }) as { tok?: string }; if (r.tok) toks.set(uid, r.tok); return r; };

test("两个班的 1 组是两个房间；同账号再进只留最新一处", () => {
  join(A1, "一班"); join(B1, "二班"); join(A2, "一班");
  assert.equal(E.board("一班").g[0].st, "2 人在准备");
  assert.equal(E.board("二班").g[0].st, "1 人在准备");
  const old = toks.get(A1)!; join(A1, "一班", 2);
  assert.equal(E.user(old), null);
  assert.deepEqual(E.board("一班").g.map((x: { g: number }) => x.g), [1, 2]);
});

test("单机局的对错由服务器重算，编造的题号不收", () => {
  const html = fs.readFileSync(new URL("../public/games/truth-factory/index.html", import.meta.url), "utf8");
  const id = Object.keys(D.QMAP)[0], q = D.QMAP[id];
  assert.deepEqual(E.grade([[id, q.a], [id, (q.a + 1) % 3], ["没有这题", 0], "x", ["__proto__", 0]]), [{ id, c: q.a, ok: true, e: q.e }, { id, c: (q.a + 1) % 3, ok: false, e: q.e }]);
  const page = html.split("/*题库开始*/")[1].split("/*题库结束*/")[0].trim();
  assert.equal(page, fs.readFileSync(new URL("../lib/truth-factory/data.js", import.meta.url), "utf8").replace("/* eslint-disable */\n", "").trim());
});

test("记录按学生汇总；教师只能看自己的班，学生看不到别班", () => {
  const id = Object.keys(D.QMAP).find((k) => D.QMAP[k].e >= 0)!, e = D.QMAP[id].e, base = { cls: "一班", role: "analyst", caseId: "gd", win: true, crack: 1, save: 0 };
  saveRound({ ...base, uid: A1, group: null, qs: [{ id, c: 0, ok: false, e }] });
  saveRound({ ...base, uid: A1, group: 3, qs: [{ id, c: 1, ok: true, e }] });
  const [r] = summary(c, { cls: "一班" });
  assert.deepEqual([r.n, r.first, r.last, r.g, r.crack, r.k[e]], [2, 0, 100, "3", 2, [1, 2]]);
  assert.equal(summary(c, { cls: "二班" }).length, 0);
  assert.equal(pickClass(c, me(T1, "T1"), "二班"), null);
  assert.equal(pickClass(c, me(T1, "T1"), "")!.cls, "一班");
  assert.equal(pickClass(c, me(T0, "T0"), "二班")!.cls, "二班");
  assert.equal(pickClass(c, me(B1, "B1"), "一班")!.cls, "二班");
});

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
async function answerOne(u: any, right: boolean) { // 把人放到证据机旁，破解到出题，再作答
  const s = u.r.sim, p = s.P[u.seat], m = s.S.m.find((x: { done: number }) => !x.done);
  for (let i = 0; i < 400 && !p.q; i++) { s.P[4].x = -99; p.x = m.x; p.y = m.y + 0.95; s.input(u.seat, { x: 0, y: 0, a: 1 }); s.step(1 / 30); }
  assert.ok(p.q, "应该出题"); const id = p.q.id, a = D.QMAP[id].a;
  E.act(u, { k: "answer", c: right ? a : (a + 1) % 3 }); await wait(120);
}
test("联机整局：打完每人存一行，中途离开的也存且不算赢", async () => {
  const count = () => Number((c.prepare("select count(*) n from truth_factory_rounds").get() as { n: number }).n), before = count();
  join(A1, "一班", 9); join(A2, "一班", 9);
  const u1 = E.user(toks.get(A1)!)!, u2 = E.user(toks.get(A2)!)!;
  E.act(u1, { k: "role", r: "analyst" }); E.act(u2, { k: "role", r: "designer" }); E.act(u1, { k: "start" });
  await answerOne(u1, true); await answerOne(u2, false);
  E.leave(u2); u1.r.sim.S.phase = "end"; await wait(300);
  const rows = c.prepare("select user_id, class, mode, group_no, win, asked, correct from truth_factory_rounds order by id desc limit 2").all() as Record<string, unknown>[];
  assert.equal(count(), before + 2);
  assert.deepEqual({ ...rows[1] }, { user_id: A2, class: "一班", mode: "team", group_no: 9, win: 0, asked: 1, correct: 0 });
  assert.equal(rows[0].user_id, A1); assert.equal(rows[0].correct, 1);
});
import { createRequire } from "node:module";
const D = createRequire(import.meta.url)("../lib/truth-factory/data.js");
