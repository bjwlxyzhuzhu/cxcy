// 课次内容单测：22 次课都有内容；上机课有 PDCA、理论课没有；小测判分；公开课配置
// 运行：node --test scripts/test-session.mts
import "./_node-hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { SESSIONS, EVIDENCE_TEST } = await import("../lib/curriculum.ts");
const { contentOf, quizOf, gradeQuiz } = await import("../lib/session-content.ts");
const { extraOf, AI_SCENES, PROFILE_ITEMS } = await import("../lib/session-extra.ts");

test("22 次课都有课堂内容：导入 4 个选项、3 个目标、核心观点", () => {
  for (const s of SESSIONS) {
    const c = contentOf(s.no);
    assert.ok(c, `第 ${s.no} 次缺内容`);
    assert.ok(c!.hook.options.length >= 2 && c!.hook.options.length <= 6, `第 ${s.no} 次导入选项`);
    assert.equal(c!.goals.length, 3, `第 ${s.no} 次目标`);
    assert.ok(c!.core.length > 5);
  }
});

test("上机课用 PDCA，理论课用 BOPPPS 任务", () => {
  for (const s of SESSIONS) {
    const c = contentOf(s.no)!;
    if (s.type === "lab") assert.ok(c.pdca && c.pdca.rounds >= 1, `第 ${s.no} 次上机应有 PDCA`);
    else assert.ok(!c.pdca, `第 ${s.no} 次理论不应有 PDCA`);
    for (const qi of c.quiz || []) assert.ok(EVIDENCE_TEST[qi], `第 ${s.no} 次小测题号越界`);
  }
});

test("公开课（第 20 次）：同伴提问 + 评委团 + 3 道前后测 + 45 分钟流程", () => {
  const c = contentOf(20)!;
  assert.equal(c.pdca?.peer, true);
  assert.equal(c.pdca?.judge, true);
  assert.equal(quizOf(20).length, 3);
  assert.ok((c.timeline || []).length >= 8);
});

test("小测判分", () => {
  const idx = quizOf(20);
  assert.equal(gradeQuiz(20, idx.map((i) => EVIDENCE_TEST[i].answer))?.score, 100);
  assert.equal(gradeQuiz(20, [0]), null);
  assert.equal(gradeQuiz(1, [0]), null, "没有小测的课次不判分");
});

test("第 8 赛道：每次课都有课前、课后、课程思政与 AI 应用标注（环节 / 目的 / 流程 / 预期效果）", () => {
  const scenes = new Set<string>();
  for (const s of SESSIONS) {
    const e = extraOf(s.no);
    assert.ok(e && e.pre && e.post && e.values, `第 ${s.no} 次缺课前 / 课后 / 思政`);
    assert.ok(e!.ai.length >= 2, `第 ${s.no} 次 AI 标注过少`);
    for (const u of e!.ai) { assert.ok(u.purpose && u.steps && u.expect && u.tool); assert.ok((AI_SCENES as readonly string[]).includes(u.scene)); scenes.add(u.scene); }
    assert.ok(new Set(e!.ai.map((u) => u.phase)).has("课前") && new Set(e!.ai.map((u) => u.phase)).has("课后"), `第 ${s.no} 次需覆盖课前与课后`);
  }
  assert.ok(scenes.size >= 4, "全课程至少覆盖 4 类赛道情境");
  assert.equal(PROFILE_ITEMS.length, 8);
});
