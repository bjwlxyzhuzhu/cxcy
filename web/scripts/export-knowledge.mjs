// 导出本机知识库为“知识包”JSON，在服务器后台“账号与系统 → 知识库 → 导入知识包”上传即可同步（不含向量）。
// 用法（web/ 目录）：node scripts/export-knowledge.mjs [来源1,来源2]   → data/知识库包_<日期>.json（data/ 不提交）
import { DatabaseSync } from "node:sqlite";
import { writeFileSync } from "node:fs";
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null;
const d = new DatabaseSync(process.env.DB_PATH || "data/app.db", { readOnly: true });
const rows = d.prepare("select source, title, tags, chunk from knowledge order by id").all()
  .filter((r) => !only || only.has(r.source))
  .map((r) => ({ source: r.source, title: r.title || "", tags: (() => { try { return JSON.parse(r.tags || "[]"); } catch { return []; } })(), chunk: r.chunk }));
const out = `data/知识库包_${new Date().toISOString().slice(0, 10)}.json`;
writeFileSync(out, JSON.stringify({ kind: "knowledge-pack", at: new Date().toISOString(), rows }), "utf8");
const by = {}; for (const r of rows) by[r.source] = (by[r.source] || 0) + 1;
console.log(out, rows.length, "块", by);
