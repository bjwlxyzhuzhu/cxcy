import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 智能体与数据治理说明页的实时数字：全平台汇总计数，不含任何个人信息。
 * 用于说明“教学智能体确实在用”（第 8 赛道附加证明材料的截图来源）与学术诚信执行情况。
 */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  const n = (sql: string, ...p: unknown[]) => { try { return Number((c.prepare(sql).get(...p) as { n: number } | undefined)?.n || 0); } catch { return 0; } };
  const declares = (c.prepare("select answer from session_answers where item_key = 'ai_declare'").all() as { answer: string }[]).map((r) => { try { return JSON.parse(r.answer) as { uses: string[] }; } catch { return { uses: [] }; } });
  return NextResponse.json({
    tutor: n("select count(*) n from usage_logs"),
    personas: n("select count(*) n from personas"),
    arenaTurns: n("select count(*) n from arena_events where kind = 'turn'"),
    judge: n("select count(*) n from session_answers where item_key like 'judge:%'"),
    peer: n("select count(*) n from session_answers where item_key like 'peer:%'"),
    pdca: n("select count(*) n from pdca_rounds"),
    certify: n("select count(*) n from onto_audit where ok = 1 and action = 'object.certify'"),
    reject: n("select count(*) n from onto_audit where ok = 1 and action = 'object.reject'"),
    declares: declares.length,
    noAi: declares.filter((d) => d.uses?.includes("没有使用 AI")).length,
    assist: n("select count(*) n from evidence_events where kind = 'assist'"),
    reviews: n("select count(*) n from agent_works where status <> 'submitted'") + n("select count(*) n from awards where status <> 'submitted'"),
  });
}
