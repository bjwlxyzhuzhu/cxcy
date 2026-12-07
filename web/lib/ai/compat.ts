import "server-only";
import OpenAI from "openai";

/**
 * 兼容 DeepSeek V4 等“默认开思考”的模型（2026-12）：
 * - DeepSeek V4（如 deepseek-v4-flash）默认开启思考模式：先输出 reasoning_content 再输出正文，
 *   思考会吃掉 max_tokens，正文常常是空的 —— 起草、评委团、对局都会显示“AI 没有返回内容”。
 * - 这里给所有发往 DeepSeek 模型的请求加上 thinking: { type: "disabled" }，直接出正文，也更快更省。
 * - 万一服务商不认这个参数、正文仍为空，非流式请求会把 reasoning_content 补到 content 里，调用方照常解析。
 * 只按模型名里含 “deepseek” 判断，不写死任何域名；中转站转发 DeepSeek 时同样生效。
 */
const isDeepSeek = (model: unknown) => /deepseek/i.test(String(model || ""));

const compatFetch = async (url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  let streaming = false, touched = false;
  if (init && typeof init.body === "string") {
    try {
      const b = JSON.parse(init.body) as Record<string, unknown>;
      if (isDeepSeek(b.model) && Array.isArray(b.messages)) {
        streaming = !!b.stream;
        if (!b.thinking) { b.thinking = { type: "disabled" }; init = { ...init, body: JSON.stringify(b) }; }
        touched = true;
      }
    } catch { /* 不是 JSON，原样发送 */ }
  }
  const res = await fetch(url, init);
  if (!touched || streaming || !res.ok) return res;
  // 非流式：正文为空而思考内容里有答案时，补到 content
  try {
    const j = await res.clone().json() as { choices?: { message?: { content?: string | null; reasoning_content?: string | null } }[] };
    const m = j.choices?.[0]?.message;
    if (m && !String(m.content || "").trim() && String(m.reasoning_content || "").trim()) {
      m.content = String(m.reasoning_content);
      const h = new Headers(res.headers); h.delete("content-length"); h.delete("content-encoding");
      return new Response(JSON.stringify(j), { status: res.status, statusText: res.statusText, headers: h });
    }
  } catch { /* 解析失败就原样返回 */ }
  return res;
};

/** 统一创建兼容 OpenAI 接口的客户端（带上面的 DeepSeek 兼容处理） */
export const makeClient = (baseURL: string, apiKey: string) => new OpenAI({ baseURL, apiKey, fetch: compatFetch });
