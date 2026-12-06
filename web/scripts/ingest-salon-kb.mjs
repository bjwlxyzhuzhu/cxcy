// 把沙龙后台导出（已脱敏）的知识库 JSON 入库到 knowledge(source=知识库·<分类>)。
// 用法（web/ 目录）： node --env-file=.env.local scripts/ingest-salon-kb.mjs <kb_clean.json>
//   - 配好 APIMART_API_KEY 时同时生成向量（AI 检索可用）；没配时只入正文，embedding 留空，之后配好 key 再跑一遍即可补齐。
//   - 按 source 先删后插，可重复执行。
import { db } from "./_db.mjs";
import OpenAI from "openai";
import { setGlobalDispatcher, ProxyAgent } from "undici";
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) { console.error("用法：node --env-file=.env.local scripts/ingest-salon-kb.mjs <kb_clean.json>"); process.exit(1); }

const proxy = process.env.DEV_PROXY || process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
if (proxy) setGlobalDispatcher(new ProxyAgent(proxy));

const admin = db();
const hasKey = !!(process.env.APIMART_API_KEY || "").trim();
const ai = hasKey ? new OpenAI({ baseURL: process.env.APIMART_BASE_URL, apiKey: process.env.APIMART_API_KEY }) : null;
const EMBED_MODEL = process.env.EMBED_MODEL || "text-embedding-3-small";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function withRetry(fn, label, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try { return await fn(); }
    catch (e) { console.warn(`  ${label} 第${i}次失败：${(e?.message || e).toString().slice(0, 90)}`); if (i === tries) throw e; await sleep(3000); }
  }
}
function chunkText(t, size = 700, overlap = 80) {
  t = (t || "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const out = [];
  for (let i = 0; i < t.length; i += size - overlap) out.push(t.slice(i, i + size));
  return out.filter((x) => x.replace(/\s/g, "").length > 40);
}
const toVec = (v) => "[" + v.join(",") + "]";
async function embedAll(texts) {
  const out = [];
  for (let i = 0; i < texts.length; i += 48) {
    const r = await withRetry(() => ai.embeddings.create({ model: EMBED_MODEL, input: texts.slice(i, i + 48) }), `嵌入 ${i}`);
    for (const d of r.data) out.push(d.embedding);
  }
  return out;
}

const docs = JSON.parse(readFileSync(file, "utf8"));
const rows = [];
for (const d of docs) {
  const cat = (d.category || "未分类").trim();
  for (const c of chunkText(d.text)) rows.push({ source: `知识库·${cat}`, title: d.title, tags: ["知识库", cat], chunk: c, embedding: null });
}
console.log(`${docs.length} 篇 → ${rows.length} 块；${hasKey ? "生成向量" : "未配置 APIMART_API_KEY，只入正文"}`);

if (hasKey) {
  const vecs = await embedAll(rows.map((r) => r.chunk));
  rows.forEach((r, i) => (r.embedding = toVec(vecs[i])));
}

for (const s of [...new Set(rows.map((r) => r.source))]) {
  await withRetry(() => admin.from("knowledge").delete().eq("source", s), `清 ${s}`);
}
for (let i = 0; i < rows.length; i += 100) {
  const { error } = await withRetry(() => admin.from("knowledge").insert(rows.slice(i, i + 100)), "插 knowledge");
  if (error) throw new Error(error.message);
}
const bySrc = {};
for (const r of rows) bySrc[r.source] = (bySrc[r.source] || 0) + 1;
console.log("✓ 入库完成", bySrc);
