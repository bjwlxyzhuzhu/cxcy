// 国家高等教育智慧教育平台（含接入平台）资源链接：赛道要求“利用国家高等教育智慧教育平台提供的资源或工具，
// 或依托生成式人工智能技术建设并运用教学智能体”。本平台属于后者；如同时引用智慧教育平台资源，在部署环境变量里配置：
//   NEXT_PUBLIC_SMARTEDU_URL   平台或课程主页地址
//   NEXT_PUBLIC_SMARTEDU_LINKS 各次课资源，JSON：{"3":[{"title":"某课程·机会识别","url":"https://…"}]}
// 代码里不写死任何域名。
export type Res = { title: string; url: string };
export const SMARTEDU_URL = process.env.NEXT_PUBLIC_SMARTEDU_URL || "";
let links: Record<string, Res[]> = {};
try { links = JSON.parse(process.env.NEXT_PUBLIC_SMARTEDU_LINKS || "{}"); } catch { links = {}; }
const ok = (u: string) => /^https?:\/\//.test(u);
export const resourcesOf = (no: number): Res[] => (links[String(no)] || []).filter((r) => r && r.title && ok(r.url));
