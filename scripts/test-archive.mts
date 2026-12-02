// 长期成长档案单测（临时库）：生命线 9 阶段判定、作品版本、教师审核范围、前后测判分、成长报告接入
// 运行：node --test scripts/test-archive.mts
import "./_node-hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = path.join(os.tmpdir(), `archive-test-${Date.now()}.db`);
process.env.DATABASE_URL = "file:" + tmp;
const { sqlite } = await import("../lib/db.ts");
const { createUser } = await import("../lib/auth.ts");
const { runAction } = await import("../lib/ontology/index.ts");
const { computeLifecycle, gradeEvidenceTest, reviewQueue, review, archiveSummary, evidenceTests } = await import("../lib/archive.ts");
const { classScope } = await import("../lib/classes.ts");
const { growthReport } = await import("../lib/growth.ts");
const { SESSIONS, HOURS, EVIDENCE_TEST, STAGES } = await import("../lib/curriculum.ts");
const { computeOutcomes } = await import("../lib/outcomes.ts");
const { computeFeedback } = await import("../lib/feedback.ts");

const c = sqlite();
const S = createUser({ account: "S1", password: "test1234", class: "一班" });
const S2 = createUser({ account: "S2", password: "test1234", class: "二班" });
const T = createUser({ account: "T1", password: "test1234", role: "teacher" });
c.prepare("insert into class_teachers (class, teacher_id) values ('一班', ?)").run(T);
const h = { userId: S, kind: "human" as const };
const P = runAction<{ id: string }>("project.create", h, { name: "钛材质检助手" }).id;
const status = (u: string) => Object.fromEntries(computeLifecycle(c, u).map((s) => [s.key, s.status]));

test("课表：22 次课 = 理论 28 + 上机 16 课时，覆盖 9 个阶段，公开课在第 20 次", () => {
  assert.equal(SESSIONS.length, 22);
  assert.deepEqual(HOURS, { theory: 28, lab: 16 });
  assert.deepEqual(SESSIONS.filter((s) => s.type === "lab").map((s) => s.no), [5, 8, 11, 13, 14, 16, 18, 20]);
  for (const st of STAGES) assert.ok(SESSIONS.some((s) => s.stage === st.key), st.label);
  assert.equal(SESSIONS.find((s) => s.open)?.no, 20);
});

test("前后测判分：按答案计百分制，题数不全不判", () => {
  assert.equal(gradeEvidenceTest(EVIDENCE_TEST.map((t) => t.answer))?.score, 100);
  assert.equal(gradeEvidenceTest(EVIDENCE_TEST.map(() => 0))?.correct, 0);
  assert.equal(gradeEvidenceTest([1, 1]), null);
  assert.equal(gradeEvidenceTest(EVIDENCE_TEST.map(() => 9)), null);
});

test("生命线：方向选择 → 定方向；赛道画像认证 → 选题", () => {
  assert.equal(status(S).direction, "todo");
  c.prepare("insert into session_answers (user_id, session_no, item_key, answer) values (?, 2, 'direction', '{\"key\":\"titanium\"}')").run(S);
  const id = runAction<{ id: string }>("object.create", h, { type: "track_profile", project_id: P, fields: { title: "钛材 AI 质检" } }).id;
  assert.equal(status(S).topic, "doing");
  runAction("object.certify", h, { type: "track_profile", id });
  const st = status(S);
  assert.equal(st.direction, "done");
  assert.equal(st.topic, "done");
});

test("作品：提交链接即“开发”完成；“部署”必须教师确认，且只能审核本班", () => {
  c.prepare("insert into agent_works (id, user_id, project_id, title, version, url, stage) values ('w1', ?, ?, '质检助手', 'V0.1', 'https://example.org/a', 'develop')").run(S, P);
  c.prepare("insert into agent_works (id, user_id, project_id, title, version, url, stage) values ('w2', ?, ?, '质检助手', 'V0.2', 'https://example.org/a', 'deployed')").run(S, P);
  c.prepare("insert into agent_works (id, user_id, title, version, url, stage) values ('w3', ?, '别班作品', 'V0.1', 'https://example.org/b', 'deployed')").run(S2);
  assert.equal(status(S).develop, "done");
  assert.equal(status(S).deploy, "doing", "待确认");
  const scope = classScope(c, T);
  const q = reviewQueue(c, scope);
  assert.ok(q.some((x) => x.id === "w2"));
  assert.ok(!q.some((x) => x.id === "w3"), "教师看不到别班");
  assert.equal(q[0].name, "", "默认不返回姓名");
  assert.equal(review(c, scope, T, "work", "w3", "confirmed", ""), false, "不能审核别班");
  assert.equal(review(c, scope, T, "work", "w2", "confirmed", "链接可访问"), true);
  assert.equal(status(S).deploy, "done");
});

test("参赛获奖：教师确认后才点亮“参赛获奖”，并计入长期成果", () => {
  c.prepare("insert into awards (id, user_id, kind, contest, level, rank, proof) values ('a1', ?, 'award', '创新大赛校赛', 'school', '一等奖', 'https://example.org/p')").run(S);
  assert.equal(status(S).compete, "doing");
  assert.equal(archiveSummary(c, S).awards, 0);
  review(c, classScope(c, T), T, "award", "a1", "confirmed", "");
  assert.equal(status(S).compete, "done");
  assert.equal(archiveSummary(c, S).awards, 1);
});

test("成长报告接入：生命线、作品、前后测、获奖", () => {
  c.prepare("insert into session_answers (user_id, session_no, item_key, answer, score) values (?, 1, 'pre_test', '{}', 50)").run(S);
  c.prepare("insert into session_answers (user_id, session_no, item_key, answer, score) values (?, 22, 'post_test', '{}', 83.3)").run(S);
  assert.deepEqual([evidenceTests(c, S).pre?.score, evidenceTests(c, S).post?.score], [50, 83.3]);
  const r = growthReport(c, S, null);
  assert.equal(r.valueAdded.testPre, 50);
  assert.equal(r.valueAdded.testPost, 83.3);
  assert.equal(r.summative.lifecycle.length, 9);
  assert.equal(r.summative.works, 1, "同名作品按一个计");
  assert.equal(r.summative.deployed, 1);
  assert.equal(r.longTerm.awards, 1);
  assert.ok(r.valueAdded.stagesNow >= 5);
});

test("八项成果数据：前后测配对、作品、获奖、参与率", () => {
  c.prepare("insert into session_answers (user_id, session_no, item_key, answer) values (?, 20, 'reflect', '{}')").run(S);
  c.prepare("insert into pdca_rounds (project_id, user_id, session_no, round_no, phase, check_result) values (?, ?, 20, 1, 'done', 'not_achieved')").run(P, S);
  const o = computeOutcomes(c, [S, S2], [P]);
  assert.equal(o.students, 2);
  assert.deepEqual([o.test.paired, o.test.pre, o.test.post], [1, 50, 83.3]);
  assert.equal(o.works.works, 2, "两位学生各一个作品");
  assert.equal(o.works.deployed, 1);
  assert.equal(o.iterate.notAchieved, 1);
  assert.equal(o.participation.perSession.find((x) => x.no === 20)?.done, 1);
  assert.equal(o.longTerm.awards[0]?.n, 1);
  assert.equal(o.lifecycle.reachedDist.reduce((a, b) => a + b, 0), 2);
});

test("个性化学习建议：进步肯定、下一次课、证据不足提醒、学情薄弱项", () => {
  c.prepare("insert into session_answers (user_id, session_no, item_key, answer) values (?, 1, 'profile', ?)").run(S, JSON.stringify({ ai_freq: 4, ai_verify: 1, ai_ethic: 3, digital: 3, interview: 2, team: 4, idea: 3, venture: 5 }));
  c.prepare("insert into pdca_rounds (project_id, user_id, session_no, round_no, phase, check_result) values (?, ?, 18, 1, 'done', 'insufficient')").run(P, S);
  const t = computeFeedback(c, S);
  assert.ok(t.some((x) => x.level === "praise"), "前测 50 → 后测 83.3 应给肯定");
  assert.ok(t.some((x) => x.level === "focus" && x.href === "/course/1"), "下一次课");
  assert.ok(t.some((x) => /证据不足/.test(x.title)));
  assert.ok(t.some((x) => x.href === "/course/15"), "AI 核实自评低 → 第 15 次课");
  assert.ok(t.length <= 6);
  const o = computeOutcomes(c, [S], [P]);
  assert.equal(o.profile.n, 1);
  assert.equal(o.profile.items.find((x) => x.key === "ai_verify")?.low, 1);
});

test.after(() => { for (const f of [tmp, tmp + "-wal", tmp + "-shm"]) { try { fs.unlinkSync(f); } catch { /* 忽略 */ } } });
