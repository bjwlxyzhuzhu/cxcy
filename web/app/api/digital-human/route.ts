import { NextResponse } from "next/server";
import { digitalHumanAvatarPaths, digitalHumanBase } from "@/lib/digital-human";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** 数字分身是否可用（只看环境变量是否配置），前端据此决定是否显示 */
export async function GET() {
  return NextResponse.json({ enabled: !!digitalHumanBase(), avatars: digitalHumanAvatarPaths().length });
}
