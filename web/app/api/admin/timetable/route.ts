import { NextResponse } from "next/server";
import OpenAI from "openai";
import { requireAdmin } from "@/lib/admin";
import { sqlite } from "@/lib/db";
import { resolveAIClient } from "@/lib/ai/resolve";
import { cleanRow, mondayOf, type TtRow } from "@/lib/timetable";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

/** 我的课表：教师 / 管理员各自维护自己的课表（按学期） */
export async function GET(req: Request) {
  const me = await requireAdmin();
  if (!me) return NextResponse.json({ error: "无权限" }, { status: 403 });
  const c = sqlite();
  const terms = c.prepare("select id, name, start_date, end_date from terms order by start_date desc").all() as { id: string; name: string; start_date: string; end_date: string }[];
  const want = new URL(req.url).searchParams.get("term_id") || "";
  const today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const term = terms.find((t) => t.id === want) || terms.find((t) => t.start_date <= today && today <= t.end_date) || terms[0] || null;
  if (!term) return NextResponse.json({ terms, term: null, rows: [], week1: "" });
  const rows = c.prepare("select id, course, class, weekday, period_start, period_end, weeks, room from timetable_entries where owner_id = ? and term_id = ? order by weekday, period_start").all(me.id, term.id);
  const w = c.prepare("select week1 from timetable_terms where owner_id = ? and term_id = ?").get(me.id, term.id) as { week1: string } | undefined;
  return NextResponse.json({ terms, term, rows, week1: w?.week1 || mondayOf(term.start_date) });
}

const PROMPT = `你是课表识别助手。图片是一张学校课表截图。请把其中每一门课的每一个上课时段提取出来，只输出 JSON，不要任何解释：
{"rows":[{"course":"课程名","class":"上课班级","weekday":1,"period_start":1,"period_end":2,"weeks":"1-16","room":"教室"}]}
规则：
- weekday：周一=1 … 周日=7；period_start / period_end 为节次数字（如“3-4节”→3 和 4）。
- weeks 写成“1-16”“1-8,10-16”“2-16双”“1-15单”这样的格式；截图里没写周次就填“1-16”。
- 同一门课在不同星期或不同节次上课，要分成多条。
- 只输出课程信息；不要输出任何人的姓名（包括任课教师）、工号或学号。看不清的字段留空字符串。`;

function visionClient(fallback: { client: OpenAI; model: string }) {
  const vm = (process.env.VISION_MODEL || "").trim();
  if (!vm) return fallback;
  if (process.env.APIMART_API_KEY && process.env.APIMART_BASE_URL) return { client: new OpenAI({ baseURL: process.env.APIMART_BASE_URL, apiKey: process.env.APIMART_API_KEY }), model: vm };
  return { client: fallback.client, model: vm };
}

export async function POST(req: Request) {
  const me = await requireAdmin();
  if (!me) return NextResponse.json({ error: "无权限" }, { status: 403 });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const c = sqlite();

  if (b.action === "recognize") {
    const img = String(b.image || "");
    if (!/^data:image\/(png|jpe?g|webp);base64,/.test(img)) return NextResponse.json({ error: "请上传 PNG / JPG / WEBP 格式的课表截图" }, { status: 400 });
    if (img.length > 8_000_000) return NextResponse.json({ error: "图片太大，请截小一点（6MB 以内）" }, { status: 400 });
    const { client, model } = visionClient(await resolveAIClient(me.id, "chat"));
    let text = "";
    try {
      const r = await client.chat.completions.create({
        model, temperature: 0,
        messages: [{ role: "user", content: [{ type: "text", text: PROMPT }, { type: "image_url", image_url: { url: img } }] }] as never,
      });
      text = r.choices[0]?.message?.content || "";
    } catch (e) {
      const m = e instanceof Error ? e.message : "未知错误";
      return NextResponse.json({ error: "识别失败：当前模型可能不支持看图（可在服务器 .env.local 设置 VISION_MODEL 为支持识图的模型）。" + m.slice(0, 120) }, { status: 502 });
    }
    const json = /\{[\s\S]*\}/.exec(text)?.[0] || "";
    let rows: TtRow[] = [];
    try { rows = ((JSON.parse(json) as { rows?: unknown[] }).rows || []).map(cleanRow).filter((x): x is TtRow => !!x).slice(0, 80); } catch { /* 下面统一报错 */ }
    if (!rows.length) return NextResponse.json({ error: "没能从截图里识别出课程，请换一张更清晰的截图，或手动添加。" }, { status: 422 });
    return NextResponse.json({ rows });
  }

  const termId = str(b.term_id, 40);
  if (!c.prepare("select 1 from terms where id = ?").get(termId)) return NextResponse.json({ error: "请先选择学期（学期由管理员在上方添加）" }, { status: 400 });

  if (b.action === "save") {
    const rows = (Array.isArray(b.rows) ? b.rows : []).map(cleanRow).filter((x): x is TtRow => !!x).slice(0, 80);
    const week1 = str(b.week1, 10);
    if (!DATE.test(week1)) return NextResponse.json({ error: "请填写第 1 周周一的日期" }, { status: 400 });
    c.exec("begin");
    try {
      c.prepare("delete from timetable_entries where owner_id = ? and term_id = ?").run(me.id, termId);
      const ins = c.prepare("insert into timetable_entries (owner_id, term_id, course, class, weekday, period_start, period_end, weeks, room) values (?, ?, ?, ?, ?, ?, ?, ?, ?)");
      for (const r of rows) ins.run(me.id, termId, r.course, r.class, r.weekday, r.period_start, r.period_end, r.weeks, r.room);
      c.prepare("insert into timetable_terms (owner_id, term_id, week1) values (?, ?, ?) on conflict(owner_id, term_id) do update set week1 = excluded.week1").run(me.id, termId, mondayOf(week1));
      c.exec("commit");
    } catch (e) { c.exec("rollback"); throw e; }
    return NextResponse.json({ ok: true, saved: rows.length });
  }
  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
