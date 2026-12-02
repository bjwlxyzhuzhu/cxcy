import "server-only";
import type { Sqlite } from "@/lib/db";
import { OBJECT_TYPES } from "@/lib/ontology/schema";

/**
 * 本体验证（auto Ontology 的 Validate 环节）：用需求方 / 用户的真实问题检验项目本体“答不答得上”。
 * 方法借鉴 NVIDIA Auto Ontology（Apache-2.0）的 check_answerable 思路：先看问题里的每个关键词能否在本体里找到对应对象，
 * 算出覆盖率；覆盖不到的词就是本体的缺口，提示团队补对象或补证据（Learn 环节）。
 * 本实现是平台内的规则匹配（不调用模型、不打分），只做提示；判断仍由团队与教师作出。
 */
const TYPES = OBJECT_TYPES.filter((t) => ["track_profile", "hmw", "task_brief", "product_version", "evidence", "test_report", "decision"].includes(t.key));
const STOP = ["为什么", "怎么样", "是不是", "能不能", "有没有", "多少", "哪些", "哪个", "什么", "怎么", "怎样", "如何", "是否", "能否", "可以", "我们", "你们", "他们", "这个", "那个", "一个", "一些", "请问", "目前", "现在", "到底", "已经", "的", "了", "吗", "呢", "吧", "啊", "是", "在", "有", "和", "与", "及", "或", "对", "把", "被", "就", "都", "也", "还", "很", "更", "最", "我", "你", "他", "她", "它", "这", "那", "请", "会", "要", "能", "让", "给", "从", "到", "用"];
const PUNCT = /[\s，。、；：？！,.;:?!“”"'‘’（）()【】\[\]《》<>\/\\|—\-·…~`@#$%^&*+=]+/g;

export type CheckHit = { id: string; type: string; label: string; title: string; certified: boolean };
export type CheckResult = { question: string; terms: { term: string; covered: boolean; hits: CheckHit[] }[]; coverage: number; answerable: boolean; certifiedHits: number; advice: string };

function textOf(row: Record<string, unknown>): string {
  return Object.entries(row).filter(([k]) => !["id", "project_id", "status", "origin", "source", "created_by", "certified_by", "certified_at", "confirmed_by", "confirmed_at", "created_at", "updated_at"].includes(k))
    .map(([, v]) => (typeof v === "string" ? v : "")).join(" ");
}
const bigrams = (s: string) => { const out: string[] = []; for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2)); return out; };

/** 从问题里取关键词：先用项目术语表命中，再按虚词与标点切分 */
export function keyTerms(question: string, glossary: string[]): string[] {
  const q = question.trim();
  const found = glossary.filter((g) => g.length >= 2 && q.includes(g));
  let rest = q;
  for (const g of found) rest = rest.split(g).join(" ");
  const stopRe = new RegExp(STOP.sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  const segs = rest.replace(PUNCT, " ").replace(stopRe, " ").split(/\s+/).map((x) => x.trim()).filter((x) => x.length >= 2 && !/^\d+$/.test(x));
  return [...new Set([...found, ...segs])].slice(0, 12);
}

export function checkAnswerable(c: Sqlite, projectId: string, question: string): CheckResult {
  const objs: (CheckHit & { text: string })[] = [];
  for (const t of TYPES) {
    for (const r of c.prepare(`select * from ${t.table} where project_id = ? and status <> 'rejected'`).all(projectId) as Record<string, unknown>[]) {
      objs.push({ id: String(r.id), type: t.key, label: t.label, title: String(r[t.titleField] || "").slice(0, 40), certified: r.status === "certified" || r.status === "confirmed", text: textOf(r) });
    }
  }
  const glossRows = c.prepare("select term, aliases from glossary_terms where (project_id = ? or project_id is null) and status <> 'rejected'").all(projectId) as { term: string; aliases: string }[];
  const gloss = glossRows.flatMap((g) => { let a: string[] = []; try { a = JSON.parse(String(g.aliases)); } catch { a = []; } return [g.term, ...a]; }).filter(Boolean);
  const terms = keyTerms(question, gloss).map((term) => {
    const tb = bigrams(term);
    const hits = objs.filter((o) => o.text.includes(term) || (tb.length >= 2 && tb.filter((b) => o.text.includes(b)).length / tb.length >= 0.6)).slice(0, 4).map(({ text: _t, ...h }) => h); // eslint-disable-line @typescript-eslint/no-unused-vars
    return { term, covered: hits.length > 0, hits };
  });
  const covered = terms.filter((t) => t.covered).length;
  const coverage = terms.length ? Math.round((covered / terms.length) * 100) : 0;
  const certifiedHits = new Set(terms.flatMap((t) => t.hits.filter((h) => h.certified).map((h) => h.id))).size;
  const answerable = coverage >= 67 && certifiedHits > 0;
  const missing = terms.filter((t) => !t.covered).map((t) => `“${t.term}”`);
  const advice = !terms.length ? "没有识别出关键词，请把问题写得更具体。"
    : answerable ? "本体基本能回答这个问题。回答时请引用命中的已认证对象作为依据。"
      : missing.length ? `本体里找不到 ${missing.join("、")}：请补充对应的对象或证据（比如访谈原话、测试数据），再请团队认证。`
        : "命中的都是草稿：请先核对并认证这些对象，再用它们回答。";
  return { question, terms, coverage, answerable, certifiedHits, advice };
}
