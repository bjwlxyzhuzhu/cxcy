// 作品点评贡献值、FDE 任务书、作品体检、多元评价、导师链接 单测（临时库）
// 运行：node --test scripts/test-fde.mts
import "./_node-hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = path.join(os.tmpdir(), `fde-test-${Date.now()}.db`);
process.env.DATABASE_URL = "file:" + tmp;
const { sqlite } = await import("../lib/db.ts");
const { createUser } = await import("../lib/auth.ts");
const { runAction } = await import("../lib/ontology/index.ts");
const { awardReview, awardAdopted, pointsOf, qualified, RULES } = await import("../lib/points.ts");
const { checkup, evalSummary, ontologyGraph, mentorLink, addExternalReview, briefOf, classProjects } = await import("../lib/fde.ts");

const c = sqlite();
const A = createUser({ account: "A1", password: "test1234", class: "一班" }); // 作品团队队长
const A2 = createUser({ account: "A2", password: "test1234", class: "一班" }); // 队友
const R = createUser({ account: "R1", password: "test1234", class: "一班" }); // 点评者
const T = createUser({ account: "T1", password: "test1234", role: "teacher" });
const P = runAction<{ id: string }>("project.create", { userId: A, kind: "human" }, { name: "钛合金螺丝质检" }).id;
c.prepare("insert into project_members (project_id, user_id, role) values (?, ?, 'member')").run(P, A2);
c.prepare("insert into agent_works (id, user_id, project_id, title, version, url, stage) values ('w1', ?, ?, '螺丝质检助手', 'V0.2', 'https://example.org/w', 'deployed')").run(A, P);
const review = (id: string, f: Record<string, unknown>) => {
  c.prepare("insert into work_reviews (id, work_id, project_id, reviewer_id, tried, rating, basis, question, highlight) values (?, 'w1', ?, ?, ?, ?, ?, ?, ?)")
    .run(id, P, f.reviewer ?? R, f.tried ?? 1, f.rating ?? 4, f.basis ?? "用户证据不足", f.question ?? "真实质检员用了几次？有记录吗？", f.highlight ?? "");
  return c.prepare("select * from work_reviews where id = ?").get(id) as never;
};

test("有效点评：点评者 +2（写亮点再 +1），作品团队每人 +1；重复调用不重复加分", () => {
  const r = review("r1", { highlight: "拍照 3 秒出结果" });
  assert.equal(qualified(r), true);
  assert.deepEqual(awardReview(c, r), { given: 3, received: 2 });
  assert.deepEqual(awardReview(c, r), { given: 0, received: 0 }, "同一条点评不重复加分");
  assert.equal(pointsOf(c, R).total, 3);
  assert.equal(pointsOf(c, A).received, 1);
  assert.equal(pointsOf(c, A2).received, 1);
});

test("无效点评不加分：没试用 / 问题太短", () => {
  const R2 = createUser({ account: "R2", password: "test1234", class: "一班" });
  const r = review("r2", { reviewer: R2, tried: 0 });
  assert.equal(qualified(r), false);
  assert.deepEqual(awardReview(c, r), { given: 0, received: 0 });
});

test("采纳：点评者 +3、回应者 +2；回应太短不加分", () => {
  const r = c.prepare("select * from work_reviews where id = 'r1'").get() as Record<string, unknown>;
  assert.equal(awardAdopted(c, { ...r, verdict: "adopted", reply: "短" } as never, A), false);
  assert.equal(awardAdopted(c, { ...r, verdict: "adopted", reply: "增加了夜班使用记录导出功能" } as never, A), true);
  assert.equal(pointsOf(c, R).total, 3 + RULES.adopted);
  assert.equal(pointsOf(c, A).adopted, RULES.reply);
});

test("每日点评上限 12", () => {
  const R3 = createUser({ account: "R3", password: "test1234", class: "一班" });
  for (let k = 0; k < 6; k++) {
    c.prepare(`insert into agent_works (id, user_id, project_id, title, version, url, stage) values ('x${k}', ?, ?, '作品${k}', 'V0.1', 'https://example.org/x', 'develop')`).run(A, P);
    c.prepare("insert into work_reviews (id, work_id, project_id, reviewer_id, tried, rating, basis, question, highlight) values (?, ?, ?, ?, 1, 5, '体验不顺', '第一次打开找不到入口怎么办？', '界面清楚')").run(`q${k}`, `x${k}`, P, R3);
    awardReview(c, c.prepare("select * from work_reviews where id = ?").get(`q${k}`) as never);
  }
  assert.equal(pointsOf(c, R3).given, RULES.dailyGiven);
});

test("教师隐藏点评后相关贡献值不再计入", () => {
  const before = pointsOf(c, R).total;
  c.prepare("update work_reviews set hidden = 1 where id = 'r1'").run();
  assert.equal(pointsOf(c, R).total, before - 3 - RULES.adopted);
  c.prepare("update work_reviews set hidden = 0 where id = 'r1'").run();
});

test("FDE 任务书、作品体检、本体图、多元评价、导师链接与验收", () => {
  const ck0 = checkup(c, P);
  assert.equal(ck0.dims.length, 6);
  assert.ok(ck0.warnings.some((w) => /任务书/.test(w)));
  c.prepare("insert into fde_briefs (project_id, client, scene, need, acceptance) values (?, '本地钛材加工企业', '夜班质检', '减少漏检', ?)").run(P, JSON.stringify(["识别 3 类缺陷", "3 分钟学会"]));
  assert.equal(briefOf(c, P)?.acceptance.length, 2);
  const t = runAction<{ id: string }>("object.create", { userId: A, kind: "human" }, { type: "track_profile", project_id: P, fields: { title: "钛材 AI 质检" } }).id;
  runAction("object.certify", { userId: A, kind: "human" }, { type: "track_profile", id: t });
  assert.equal(ontologyGraph(c, P).nodes.length, 1);
  const ck = checkup(c, P);
  assert.ok((ck.dims.find((d) => d.key === "ontology")?.score || 0) > 0);
  assert.ok((ck.dims.find((d) => d.key === "users")?.score || 0) > 0, "有效点评计入用户试用评价");
  // 导师链接：有效 / 过期 / 停用
  c.prepare("insert into mentor_links (id, token, teacher_id, class, session_no, alias, expires_at) values ('L1', 'tok_valid_aaaaaaaaaaaaaaaaaaaa', ?, '一班', 20, '产业导师 A', ?)").run(T, new Date(Date.now() + 3600_000).toISOString());
  c.prepare("insert into mentor_links (id, token, teacher_id, class, session_no, alias, expires_at) values ('L2', 'tok_expired_aaaaaaaaaaaaaaaaaa', ?, '一班', 20, '产业导师 B', ?)").run(T, new Date(Date.now() - 1000).toISOString());
  assert.ok(mentorLink(c, "tok_valid_aaaaaaaaaaaaaaaaaaaa"));
  assert.equal(mentorLink(c, "tok_expired_aaaaaaaaaaaaaaaaaa"), null);
  assert.equal(mentorLink(c, "bad"), null);
  assert.equal(classProjects(c, "一班")[0].id, P);
  addExternalReview(c, { project_id: P, session_no: 20, kind: "mentor", link_id: "L1", alias: "产业导师 A", strengths: "贴近车间", issues: "缺夜班数据", suggestion: "补两周试用记录", acceptance: "pass" });
  assert.equal(briefOf(c, P)?.status, "accepted");
  const e = evalSummary(c, P, 20);
  assert.equal(e.mentor.length, 1);
  assert.equal(e.peer.count >= 1, true);
  assert.equal(e.machine.dims.find((d) => d.key === "delivery")?.score, 50, "作品未经教师确认部署（0）+ 任务书验收通过（50）");
});

test.after(() => { for (const f of [tmp, tmp + "-wal", tmp + "-shm"]) { try { fs.unlinkSync(f); } catch { /* 忽略 */ } } });
