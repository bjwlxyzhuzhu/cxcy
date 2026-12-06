// 把省级精品课件（理论课 5 个模块 + 实践课 8 次）的 PPTX 逐页文字入库到 knowledge(source=精品课件)，
// 每块标题带“模块X · 第N–M页”，AI 助教引用时能告诉学生去看哪一页。
// 用法（web/ 目录）： node --env-file=.env.local scripts/ingest-courseware.mjs <含 理论课PPT/实践课PPT 的目录>
//   - 只读 PPTX 里的文字，不拷课件文件；入库前做与 ingest-course-pack 相同的脱敏。
//   - 配好 APIMART_API_KEY 时同时生成向量；没配时只入正文。可重复执行（按 source 先删后插）。
import { db } from "./_db.mjs";
import OpenAI from "openai";
import JSZip from "jszip";
import { setGlobalDispatcher, ProxyAgent } from "undici";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

const ROOT = process.argv[2];
if (!ROOT || !existsSync(ROOT)) { console.error("用法：node --env-file=.env.local scripts/ingest-courseware.mjs <课件目录>"); process.exit(1); }
const SOURCE = "精品课件";

const proxy = process.env.DEV_PROXY || process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
if (proxy) setGlobalDispatcher(new ProxyAgent(proxy));
const admin = db();
const hasKey = !!(process.env.APIMART_API_KEY || "").trim();
const ai = hasKey ? new OpenAI({ baseURL: process.env.APIMART_BASE_URL, apiKey: process.env.APIMART_API_KEY }) : null;
const EMBED_MODEL = process.env.EMBED_MODEL || "text-embedding-3-small";

const desens = (s) => (s || "")
  .replace(/宝鸡文理学院|宝职文理学院|文理学院/g, "本校").replace(/宝鸡钛谷/g, "中国钛谷")
  .replace(/宝鸡市?/g, "本地").replace(/朱丽叶(老师)?/g, "授课教师");
const unxml = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function withRetry(fn, label, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try { return await fn(); }
    catch (e) { console.warn(`  ${label} 第${i}次失败：${(e?.message || e).toString().slice(0, 90)}`); if (i === tries) throw e; await sleep(3000); }
  }
}

/** 读出每页文字（按段落换行） */
async function slidesOf(file) {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const names = Object.keys(zip.files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => parseInt(a.match(/(\d+)\.xml/)[1]) - parseInt(b.match(/(\d+)\.xml/)[1]));
  const out = [];
  for (const n of names) {
    const x = await zip.file(n).async("string");
    const paras = [...x.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((m) => [...m[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => unxml(t[1])).join("").trim()).filter(Boolean);
    out.push(desens(paras.join("\n")));
  }
  return out;
}

/** 相邻页合并成约 700 字一块，记录页码范围 */
function pack(slides, label) {
  const items = []; let buf = [], from = 1, len = 0;
  const flush = (to) => { if (buf.length) items.push({ title: `${label} · 第${from === to ? from : `${from}–${to}`}页`, chunk: buf.join("\n\n") }); buf = []; len = 0; };
  slides.forEach((s, i) => {
    if (!s || s.replace(/\s/g, "").length < 8) return;
    if (len && len + s.length > 700) flush(i);
    if (!buf.length) from = i + 1;
    buf.push(s); len += s.length;
  });
  flush(slides.length);
  return items;
}

const files = [];
for (const sub of ["理论课PPT", "实践课PPT"]) {
  const dir = path.join(ROOT, sub);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => /\.pptx$/i.test(x))) files.push({ sub, f, p: path.join(dir, f) });
}
const ORDER = "一二三四五六七八";
const key = (x) => (x.sub === "理论课PPT" ? 0 : 100) + (ORDER.indexOf((x.f.match(/模块(.)/) || [])[1]) + 1 || parseInt((x.f.match(/实践课(\d+)/) || [])[1] || 0));
files.sort((a, b) => key(a) - key(b));

const items = [];
for (const x of files) {
  const label = x.f.replace(/《创新创业基础》|\.pptx$/gi, "").trim();
  const kind = x.sub === "理论课PPT" ? "理论课" : "实践课";
  const slides = await slidesOf(x.p);
  const got = pack(slides, label).map((it) => ({ ...it, tags: ["精品课件", kind, label] }));
  items.push(...got);
  console.log(`  ${label}：${slides.length} 页 → ${got.length} 块`);
}

let vecs = [];
if (hasKey) {
  for (let i = 0; i < items.length; i += 48) {
    const r = await withRetry(() => ai.embeddings.create({ model: EMBED_MODEL, input: items.slice(i, i + 48).map((x) => x.chunk) }), "嵌入");
    for (const d of r.data) vecs.push("[" + d.embedding.join(",") + "]");
  }
}
await withRetry(() => admin.from("knowledge").delete().eq("source", SOURCE), "清旧块");
const rows = items.map((x, i) => ({ source: SOURCE, title: x.title, chunk: x.chunk, tags: x.tags, embedding: vecs[i] || null }));
for (let i = 0; i < rows.length; i += 100) {
  const { error } = await withRetry(() => admin.from("knowledge").insert(rows.slice(i, i + 100)), "插 knowledge");
  if (error) throw new Error(error.message);
}
console.log(`✓ knowledge[${SOURCE}] +${rows.length} 块（${hasKey ? "含向量" : "未配置 APIMART_API_KEY，只入正文"}）`);
