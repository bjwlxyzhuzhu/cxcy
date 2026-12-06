import "server-only";
import { sqlite } from "@/lib/db";

/**
 * 平台默认大模型（管理员在后台“模型配置”里填写，存在 app_config 表 key = 'llm'，不新建表）。
 * 任何兼容 OpenAI 接口格式的服务都可以：DeepSeek 官方接口、中转站等。代码里不写死任何域名。
 * 优先级：学生 / 教师自己绑定的密钥 > 后台模型配置 > 环境变量 CHAT_BASE_URL / CHAT_API_KEY > APIMart。
 * 密钥只在服务端读取，接口永远不把完整密钥返回给浏览器。
 */
export type PlatformLLM = { base_url: string; api_key: string; model: string; enabled: boolean; label?: string; mode?: "deepseek" | "tokenone" };

export function getPlatformLLM(): PlatformLLM | null {
  try {
    const r = sqlite().prepare("select value from app_config where key = 'llm'").get() as { value: string } | undefined;
    if (!r) return null;
    const v = JSON.parse(String(r.value)) as PlatformLLM;
    return v && v.enabled && v.base_url && v.api_key && v.model ? v : null;
  } catch { return null; }
}

/** 是否有可用的平台模型（后台配置或环境变量）；没有时评委团等功能自动改用题库 */
export const hasPlatformModel = () => !!getPlatformLLM() || !!process.env.CHAT_API_KEY || !!process.env.APIMART_API_KEY;
