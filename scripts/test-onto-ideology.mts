// 本体验证（auto Ontology 的 Validate 环节）、课程思政 22 次课映射、FDE 真实项目库 单测（临时库）
// 运行：node --test scripts/test-onto-ideology.mts
import "./_node-hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const tmp = path.join(os.tmpdir(), `onto-test-${Date.now()}.db`);
process.env.DATABASE_URL = "file:" + tmp;
const { sqlite } = await import("../lib/db.ts");
const { createUser } = await import("../lib/auth.ts");
const { runAction } = await import("../lib/ontology/index.ts");
const { keyTerms, checkAnswerable } = await import("../lib/ontoCheck.ts");
const { IDEOLOGY, ELEMENTS, ideologyOf } = await import("../lib/ideology.ts");
const { FDE_PROJECTS, fdeProjectOf } = await import("../lib/fde-projects.ts");
const { extraOf } = await import("../lib/session-extra.ts");

const c = sqlite();
const A = createUser({ account: "A1", password: "test1234", class: "一班" });
const P = runAction<{ id: string }>("project.create", { userId: A, kind: "human" }, { name: "钛合金螺丝" }).id;

test("keyTerms：术语表优先命中，去掉虚词与标点", () => {
  const t = keyTerms("夜班质检员一晚上要检多少颗螺丝？", ["质检员"]);
  assert.ok(t.includes("质检员"));
  assert.ok(t.every((x) => x.length >= 2));
  assert.ok(!t.includes("多少"));
  assert.deepEqual(keyTerms("？？", []), []);
});

test("checkAnswerable：空本体答不上；有已认证证据后覆盖率上升且可回答", () => {
  const q = "夜班质检员漏检螺纹缺陷";
  const r0 = checkAnswerable(c, P, q);
  assert.equal(r0.coverage, 0);
  assert.equal(r0.answerable, false);
  assert.match(r0.advice, /找不到/);
  c.prepare("insert into evidence_items (id, project_id, content, quote, status) values ('e1', ?, '访谈：夜班质检员疲劳时容易漏检螺纹缺陷', '凌晨三点眼睛就花了', 'draft')").run(P);
  const r1 = checkAnswerable(c, P, q);
  assert.ok(r1.coverage >= 67);
  assert.equal(r1.answerable, false, "命中的只是草稿，不能算答得上");
  c.prepare("update evidence_items set status = 'certified' where id = 'e1'").run();
  const r2 = checkAnswerable(c, P, q);
  assert.equal(r2.answerable, true);
  assert.equal(r2.certifiedHits, 1);
});

test("课程思政：22 次课每课一条，元素来自 9 个思政元素，均有情境、问题和出处", () => {
  assert.equal(IDEOLOGY.length, 22);
  assert.deepEqual(IDEOLOGY.map((r) => r.no), Array.from({ length: 22 }, (_, i) => i + 1));
  for (const r of IDEOLOGY) {
    assert.ok((ELEMENTS as readonly string[]).includes(r.element), `第 ${r.no} 课元素不在清单内：${r.element}`);
    for (const k of ["short", "knowledge", "scene", "method", "question", "source"] as const) assert.ok(String(r[k]).trim().length > 0, `第 ${r.no} 课缺 ${k}`);
  }
  assert.equal(ideologyOf(99), null);
  assert.match(extraOf(3)?.values || "", new RegExp(ideologyOf(3)!.element));
});

test("FDE 真实项目库：5 个项目，键唯一，需求写成待确认的问题，不含预置成果", () => {
  assert.equal(FDE_PROJECTS.length, 5);
  assert.equal(new Set(FDE_PROJECTS.map((p) => p.key)).size, 5);
  for (const p of FDE_PROJECTS) {
    assert.ok(p.name && p.client && p.scene && p.need);
    assert.match(p.need, /待与需求方确认/);
  }
  assert.equal(fdeProjectOf("titanium-screw")?.name, "钛合金螺丝");
  assert.equal(fdeProjectOf("nope"), null);
});

test.after(() => { for (const f of [tmp, tmp + "-wal", tmp + "-shm"]) { try { fs.unlinkSync(f); } catch { /* 忽略 */ } } });
