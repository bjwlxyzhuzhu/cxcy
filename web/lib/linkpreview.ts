import "server-only";
import dns from "node:dns/promises";
import net from "node:net";

/**
 * 作品链接预览（2026-12-07）：服务器抓一次作品网页，识别标题、分享图（og:image / twitter:image），
 * 以及这个网页能不能嵌进 iframe（X-Frame-Options / CSP frame-ancestors），供作品广场生成缩略图。
 * 只读网页开头 512KB，5 秒超时，结果在内存里缓存 6 小时。不调用任何第三方服务。
 * 安全：只允许 http/https；生产环境拒绝内网、回环、链路本地地址，防止借作品链接探测服务器内网。
 */
export type Preview = { title: string; image: string; frameable: boolean; host: string; ok: boolean };
const cache = new Map<string, { at: number; v: Preview }>();
const TTL = 6 * 3600_000;

function privateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const s = ip.toLowerCase();
  return s === "::1" || s === "::" || s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80") || s.startsWith("::ffff:127.") || s.startsWith("::ffff:10.") || s.startsWith("::ffff:192.168.");
}

async function safe(u: URL) {
  if (!/^https?:$/.test(u.protocol)) return false;
  if (process.env.NODE_ENV !== "production") return true;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) return false;
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true }).catch(() => [])).map((x) => x.address);
  return ips.length > 0 && !ips.some(privateIp);
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
function meta(html: string, keys: string[]) {
  for (const k of keys) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']+)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${k}["']`, "i");
    const m = html.match(re1) || html.match(re2);
    if (m) return decode(m[1]);
  }
  return "";
}

export async function previewOf(raw: string): Promise<Preview> {
  let u: URL;
  try { u = new URL(raw); } catch { return { title: "", image: "", frameable: false, host: "", ok: false }; }
  const hit = cache.get(u.href);
  if (hit && Date.now() - hit.at < TTL) return hit.v;
  const v: Preview = { title: "", image: "", frameable: false, host: u.host, ok: false };
  try {
    let cur = u;
    let res: Response | null = null;
    for (let i = 0; i < 4; i++) { // 手动跟随跳转，每一跳都做地址检查
      if (!(await safe(cur))) throw new Error("blocked");
      res = await fetch(cur, { redirect: "manual", signal: AbortSignal.timeout(5000), headers: { "User-Agent": "Mozilla/5.0 (compatible; WorksThumb/1.0)", Accept: "text/html,*/*" } });
      const loc = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && loc) { cur = new URL(loc, cur); continue; }
      break;
    }
    if (res && res.ok) {
      const xfo = (res.headers.get("x-frame-options") || "").toLowerCase();
      const csp = (res.headers.get("content-security-policy") || "").toLowerCase();
      const fa = csp.match(/frame-ancestors([^;]*)/)?.[1]?.trim() || "";
      v.frameable = !xfo && (!fa || fa.includes("*"));
      const ct = res.headers.get("content-type") || "";
      if (ct.startsWith("image/")) { v.image = cur.href; v.ok = true; }
      else if (ct.includes("html")) {
        const reader = res.body?.getReader();
        let html = "", got = 0;
        if (reader) {
          const dec = new TextDecoder();
          while (got < 512 * 1024) { const { done, value } = await reader.read(); if (done) break; got += value.length; html += dec.decode(value, { stream: true }); if (/<\/head>/i.test(html)) break; }
          reader.cancel().catch(() => {});
        }
        v.title = (meta(html, ["og:title", "twitter:title"]) || decode(html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || "")).slice(0, 80);
        const img = meta(html, ["og:image", "og:image:url", "twitter:image", "twitter:image:src"]);
        if (img) { try { v.image = new URL(img, cur).href; } catch { /* 地址不合法就不用 */ } }
        v.ok = true;
      }
    }
  } catch { /* 抓不到就用默认封面 */ }
  cache.set(u.href, { at: Date.now(), v });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return v;
}
