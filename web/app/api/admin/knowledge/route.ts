import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { db, sqlite, tx } from "@/lib/db";

export const runtime = "nodejs";

/** 知识库统计（service-role，knowledge 无客户端读策略）：按 source 分组计数 + cases/templates 总数。 */
export async function GET() {
  const me = await requireAdmin();
  if (!me) return NextResponse.json({ error: "无管理员权限" }, { status: 403 });
  const admin = db();

  // 分页拉 source 列做分组计数（不受单次 1000 行上限影响）
  const bySource = new Map<string, number>();
  let total = 0;
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from("knowledge").select("source").range(from, from + 999);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const batch = (data as { source: string }[]) || [];
    for (const r of batch) { const s = r.source || "(无来源)"; bySource.set(s, (bySource.get(s) || 0) + 1); }
    total += batch.length;
    if (batch.length < 1000) break;
  }
  const sources = [...bySource.entries()].map(([source, n]) => ({ source, n })).sort((a, b) => b.n - a.n);

  const [casesRes, tplRes] = await Promise.all([
    admin.from("cases").select("id", { count: "exact", head: true }),
    admin.from("templates").select("id", { count: "exact", head: true }),
  ]);
  const embedded = Number((sqlite().prepare("select count(*) n from knowledge where embedding is not null").get() as { n: number }).n);
  return NextResponse.json({ knowledge: total, embedded, sources, cases: casesRes.count || 0, templates: tplRes.count || 0 });
}

/**
 * 按来源删除知识块；或导入知识包（op = "import"）。
 * 知识包是本机用 scripts/export-knowledge.mjs 导出的 JSON：{ rows: [{ source, title, tags, chunk }] }。
 * 导入时按来源整体替换（先删该来源旧块，再插入），可重复导入；不含向量时 AI 助教用关键词检索。
 */
export async function POST(req: Request) {
  const me = await requireAdmin();
  if (!me) return NextResponse.json({ error: "无管理员权限" }, { status: 403 });
  let body: { op?: string; source?: string; rows?: { source?: string; title?: string; tags?: unknown; chunk?: string }[] };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误（知识包须为 JSON）" }, { status: 400 }); }
  if (body.op === "import") {
    const rows = (Array.isArray(body.rows) ? body.rows : [])
      .map((r) => ({ source: String(r.source || "").trim().slice(0, 60), title: String(r.title || "").slice(0, 200), tags: JSON.stringify(Array.isArray(r.tags) ? r.tags.slice(0, 20) : []), chunk: String(r.chunk || "").slice(0, 6000) }))
      .filter((r) => r.source && r.chunk.trim());
    if (!rows.length) return NextResponse.json({ error: "知识包里没有可导入的知识块" }, { status: 400 });
    if (rows.length > 20000) return NextResponse.json({ error: "知识包太大（超过 20000 块），请分来源导出" }, { status: 400 });
    const sources = [...new Set(rows.map((r) => r.source))];
    tx((x) => {
      const del = x.prepare("delete from knowledge where source = ?");
      for (const s of sources) del.run(s);
      const ins = x.prepare("insert into knowledge (source, title, tags, chunk) values (?, ?, ?, ?)");
      for (const r of rows) ins.run(r.source, r.title, r.tags, r.chunk);
    });
    return NextResponse.json({ ok: true, imported: rows.length, sources: sources.map((s) => ({ source: s, n: rows.filter((r) => r.source === s).length })) });
  }
  if (body.op !== "delete-source" || !body.source) return NextResponse.json({ error: "参数错误" }, { status: 400 });
  const admin = db();
  const { error, count } = await admin.from("knowledge").delete({ count: "exact" }).eq("source", body.source);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, deleted: count || 0 });
}
