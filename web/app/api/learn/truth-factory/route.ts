import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { ABILITIES, pickClass, summary, whoami } from "@/lib/truth-factory/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 《真相工厂》学习记录：学生只看自己；教师按班看，?csv=1 下载表格 */
export async function GET(req: Request) {
  const u = await getUser();
  if (!u) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite(), q = new URL(req.url).searchParams, me = whoami(c, u.id, u.account);
  if (!me.teacher) return NextResponse.json({ teacher: false, abilities: ABILITIES, mine: summary(c, { uid: u.id })[0] || null });
  const p = pickClass(c, me, q.get("class") || "");
  if (!p) return NextResponse.json({ error: "没有权限看这个班" }, { status: 403 });
  const rows = summary(c, { cls: p.cls });
  if (q.get("csv")) {
    const cell = (v: unknown) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
    const head = ["学号", "姓名", "组", "局数", "第一局正确率", "最近一局正确率", "拿到证据", "救出队友", ...ABILITIES.map((a) => a + "正确率"), "最近一次"];
    const body = rows.map((r) => [r.student_no, r.name, r.g, r.n, r.first + "%", r.last + "%", r.crack, r.save, ...r.k.map(([a, b]) => (b ? Math.round((a / b) * 100) + "%" : "")), new Date(r.at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" })]);
    return new Response("\ufeff" + [head, ...body].map((l) => l.map(cell).join(",")).join("\r\n"), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`真相工厂_${p.cls || "未分班"}.csv`)}`, "Cache-Control": "no-store" },
    });
  }
  return NextResponse.json({ teacher: true, abilities: ABILITIES, cls: p.cls, classes: p.options, rows });
}
