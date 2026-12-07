import "server-only";
import { sqlite } from "@/lib/db";

/**
 * 知识库关键词检索（2026-12-07）：没有配置向量接口、或知识块没有向量时，AI 助教仍能用上知识库。
 * 做法：把提问拆成中文双字词 + 英文 / 数字词，统计每个知识块命中了多少个不同的词（标题命中加倍），取最高的几块。
 * 全部在本机 SQLite 里算，不调用任何外部服务；知识块几千条以内毫秒级。
 */
type Row = { id: number; source: string; title: string; chunk: string; low: string; tlow: string };
let cache: { key: string; rows: Row[] } | null = null;

function rows(): Row[] {
  const c = sqlite();
  const k = c.prepare("select count(*) n, coalesce(max(id), 0) m from knowledge").get() as { n: number; m: number };
  const key = `${k.n}:${k.m}`;
  if (cache?.key === key) return cache.rows;
  const all = (c.prepare("select id, source, title, chunk from knowledge").all() as { id: number; source: string; title: string | null; chunk: string }[])
    .map((r) => ({ id: Number(r.id), source: r.source, title: r.title || "", chunk: r.chunk, low: r.chunk.toLowerCase(), tlow: (r.title || "").toLowerCase() }));
  cache = { key, rows: all };
  return all;
}

// 常见虚词组合不算关键词
const STOP = new Set(["我们", "你们", "他们", "这个", "那个", "什么", "怎么", "如何", "可以", "一个", "就是", "还是", "或者", "以及", "因为", "所以", "但是", "如果", "是否", "请问", "帮我", "一下", "需要", "应该", "有没", "没有", "的是", "了吗", "是什", "么样", "怎样"]);

export function terms(q: string): string[] {
  const s = q.toLowerCase();
  const out = new Set<string>();
  for (const w of s.match(/[a-z0-9][a-z0-9.+#-]{1,}/g) || []) out.add(w);
  for (const seg of s.match(/[一-鿿]+/g) || []) {
    for (let i = 0; i + 1 < seg.length; i++) { const t = seg.slice(i, i + 2); if (!STOP.has(t)) out.add(t); }
  }
  return [...out].slice(0, 60);
}

export function keywordSearch(q: string, n = 6) {
  const ts = terms(q);
  if (ts.length < 2) return [];
  const need = Math.max(2, Math.ceil(ts.length * 0.15));
  const scored: { id: number; source: string; title: string; chunk: string; similarity: number }[] = [];
  for (const r of rows()) {
    let hit = 0, score = 0;
    for (const t of ts) {
      const inT = r.tlow.includes(t), inC = r.low.includes(t);
      if (inT || inC) { hit++; score += inT ? 2 : 1; }
    }
    if (hit >= need) scored.push({ id: r.id, source: r.source, title: r.title, chunk: r.chunk, similarity: score / (ts.length * 2) });
  }
  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, n);
}
