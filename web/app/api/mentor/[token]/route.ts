import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 导师链接已停用：产业导师改为到现场口头点评，由组长在“我的项目”里记录导师建议
const gone = () => NextResponse.json({ error: "导师点评链接已停用：导师现场点评，由组长在平台记录" }, { status: 410 });
export async function GET() { return gone(); }
export async function POST() { return gone(); }
