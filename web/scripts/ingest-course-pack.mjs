// 把《创新创业基础》课程资源包（省级精品课件配套）入库：50 个区域产业案例 → cases，备赛资源包 → templates，
// 理论/实践作业 19 次 + 案例 + 备赛资源正文 → knowledge（AI 助教可引用）。
// 用法（web/ 目录）： node --env-file=.env.local scripts/ingest-course-pack.mjs <课件-计算机学院-创新创业基础 目录>
//   - 文件本体（docx/png/pptx）已在 public/library 下，本脚本只写数据库，不拷文件。
//   - 入库前统一脱敏：校名 → 本校、城市名 → 本地（保留“中国钛谷”）、教师姓名 → 授课教师。
//   - 配好 APIMART_API_KEY 时同时生成向量；没配时只入正文，之后配好 key 再跑一遍即可。可重复执行。
import { db } from "./_db.mjs";
import OpenAI from "openai";
import mammoth from "mammoth";
import { setGlobalDispatcher, ProxyAgent } from "undici";
import { readdirSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = process.argv[2];
if (!ROOT || !existsSync(ROOT)) { console.error("用法：node --env-file=.env.local scripts/ingest-course-pack.mjs <课件目录>"); process.exit(1); }
const PACK = path.join(ROOT, "课程资源包_AI区域产业版（习题、案例）");
const TPL_DIR = path.join(ROOT, "备赛资源包");
const WEB = path.resolve(fileURLToPath(import.meta.url), "../..");
const PUB = path.join(WEB, "public");

const proxy = process.env.DEV_PROXY || process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
if (proxy) setGlobalDispatcher(new ProxyAgent(proxy));
const admin = db();
const hasKey = !!(process.env.APIMART_API_KEY || "").trim();
const ai = hasKey ? new OpenAI({ baseURL: process.env.APIMART_BASE_URL, apiKey: process.env.APIMART_API_KEY }) : null;
const EMBED_MODEL = process.env.EMBED_MODEL || "text-embedding-3-small";

/** 脱敏：顺序有讲究，长词在前 */
export function desens(s) {
  return (s || "")
    .replace(/宝鸡文理学院|宝职文理学院|文理学院/g, "本校")
    .replace(/宝鸡钛谷/g, "中国钛谷")
    .replace(/宝鸡市?/g, "本地")
    .replace(/朱丽叶(老师)?/g, "授课教师");
}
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
const docxText = async (p) => desens((await mammoth.extractRawText({ path: p })).value || "");
const lines = (t) => t.split(/\n+/).map((s) => s.trim()).filter(Boolean);

async function putKnowledge(source, items) {
  if (!items.length) return;
  let vecs = [];
  if (hasKey) {
    for (let i = 0; i < items.length; i += 48) {
      const r = await withRetry(() => ai.embeddings.create({ model: EMBED_MODEL, input: items.slice(i, i + 48).map((x) => x.chunk) }), "嵌入");
      for (const d of r.data) vecs.push("[" + d.embedding.join(",") + "]");
    }
  }
  await withRetry(() => admin.from("knowledge").delete().eq("source", source), "清 " + source);
  const rows = items.map((x, i) => ({ source, title: x.title, chunk: x.chunk, tags: x.tags || [], embedding: vecs[i] || null }));
  for (let i = 0; i < rows.length; i += 100) {
    const { error } = await withRetry(() => admin.from("knowledge").insert(rows.slice(i, i + 100)), "插 knowledge");
    if (error) throw new Error(error.message);
  }
  console.log(`  knowledge[${source}] +${rows.length} 块`);
}

// ---------- 案例：docx 按“一、案例定位 / 二、案例情境 / 三、课堂任务 / 四、讨论问题”切段 ----------
function parseCase(text, num) {
  const L = lines(text);
  const title = (L[0] || "").replace(/^案例\d+[：:]\s*/, "");
  const after = (label) => { const i = L.indexOf(label); return i >= 0 ? L[i + 1] || "" : ""; };
  const block = (start, end) => {
    const a = L.findIndex((s) => s.includes(start)); if (a < 0) return [];
    const b = L.findIndex((s, i) => i > a && /^[一二三四五六七八九十]、/.test(s));
    return L.slice(a + 1, b < 0 ? undefined : b).filter((s) => !end || !s.includes(end));
  };
  const [region = "", ...ind] = after("区域连接").split("·").map((s) => s.trim());
  const points = after("核心知识点").split(/[、，,]/).map((s) => s.trim()).filter(Boolean);
  const situation = block("案例情境").join("\n");
  const task = block("课堂任务").join("\n");
  const questions = block("讨论问题").map((s) => s.replace(/^[•·\-\d.、\s]+/, "")).filter(Boolean);
  const module = after("对应模块"), aiPoint = after("AI融入点");
  const code = `case-${String(num).padStart(2, "0")}`;
  return { code, title, region, industry: ind.join(" · "), points, situation, task, questions, module, aiPoint };
}

async function ingestCases() {
  const dir = path.join(PACK, "01_课程案例50个");
  const files = readdirSync(dir).filter((f) => /^案例\d+_.*\.docx$/.test(f)).sort();
  const rows = [], kn = [];
  for (const f of files) {
    const num = parseInt(f.match(/^案例(\d+)/)[1]);
    const text = await docxText(path.join(dir, f));
    const c = parseCase(text, num);
    const img = `/library/cases/${c.code}.png`, doc = `/library/cases/${c.code}.docx`;
    rows.push({
      code: c.code, title: c.title, region: c.region, industry: c.industry, points: c.points,
      situation: c.situation, task: c.task, questions: c.questions, analysis: [],
      image: existsSync(path.join(PUB, img)) ? img : null, doc: existsSync(path.join(PUB, doc)) ? doc : null,
      tags: [c.industry, c.module].filter(Boolean),
    });
    for (const ch of chunkText(text)) kn.push({ title: c.title, chunk: ch, tags: ["案例", c.module].filter(Boolean) });
  }
  const { error } = await withRetry(() => admin.from("cases").upsert(rows, { onConflict: "code" }), "写 cases");
  if (error) throw new Error(error.message);
  console.log(`案例 cases：${rows.length} 条`);
  await putKnowledge("案例", kn);
}

// ---------- 模板：文件已在 public/library/templates/tpl-NN.ext ----------
function categoryOf(name) {
  if (/计划书|BP/i.test(name)) return "计划书";
  if (/PPT|路演/.test(name)) return "路演PPT";
  if (/合同/.test(name)) return "合同";
  if (/专利|软著|查新|检测|成果|批示|论文/.test(name)) return "申报材料";
  if (/指南|命题|手册|事项|问题|话术|目录|介绍/.test(name)) return "备赛指南";
  return "其他";
}
async function ingestTemplates() {
  const files = readdirSync(TPL_DIR).filter((f) => /^\d+_.*\.(docx|pptx)$/i.test(f)).sort();
  const rows = [], kn = [];
  for (const f of files) {
    const num = f.match(/^(\d+)/)[1];
    const ext = f.split(".").pop().toLowerCase();
    const file = `/library/templates/tpl-${num}.${ext}`;
    if (!existsSync(path.join(PUB, file))) { console.warn("  缺文件", file); continue; }
    const name = desens(f.replace(/^\d+_/, "").replace(/\.(docx|pptx)$/i, ""));
    const category = categoryOf(name);
    let intro = "";
    if (ext === "docx") {
      const t = await docxText(path.join(TPL_DIR, f));
      intro = lines(t).slice(1).find((s) => s.length >= 20)?.slice(0, 120) || "";
      for (const ch of chunkText(t)) kn.push({ title: name, chunk: ch, tags: ["备赛资源", category] });
    }
    rows.push({ name, category, file, ext, size_kb: Math.round(statSync(path.join(PUB, file)).size / 1024), intro, sort: parseInt(num), tags: [category] });
  }
  await withRetry(() => admin.from("templates").delete().neq("id", 0), "清 templates");
  const { error } = await withRetry(() => admin.from("templates").insert(rows), "插 templates");
  if (error) throw new Error(error.message);
  console.log(`模板 templates：${rows.length} 条`);
  await putKnowledge("备赛资源", kn);
}

// ---------- 作业：只进知识库，供 AI 助教讲解作业要求 ----------
async function ingestHomework() {
  const kn = [];
  for (const sub of ["02_理论课作业11次", "03_实践课作业8次"]) {
    const dir = path.join(PACK, sub);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".docx")).sort()) {
      const title = desens(f.replace(/\.docx$/, ""));
      for (const ch of chunkText(await docxText(path.join(dir, f)))) kn.push({ title, chunk: ch, tags: ["课程作业", sub.includes("理论") ? "理论课" : "实践课"] });
    }
  }
  await putKnowledge("课程作业", kn);
}

console.log(`== 课程资源包入库（${hasKey ? "含向量" : "未配置 APIMART_API_KEY，只入正文"}）==`);
await ingestCases();
await ingestTemplates();
await ingestHomework();
console.log("== 完成 ==");
