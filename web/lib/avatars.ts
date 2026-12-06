// 我的头像：卡通 / 男生 / 女生 / 导师 / 上传。图片都是 AI 生成的虚拟形象（public/avatars、public/crew），不对应任何真人。
// 头像只存在本机浏览器（localStorage 的 av_xj），全站共用；换了头像会广播 av-change 事件，各处立即刷新。
export const AV_KEY = "av_xj";
export const AV_EVENT = "av-change";

export const ANIMALS = ["🐼", "🐯", "🦊", "🐰", "🐻", "🐶", "🐱", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔", "🐧", "🐦", "🦆", "🦉", "🦅", "🦄", "🐝"];

export const AVATAR_GROUPS: { key: string; label: string; items: string[] }[] = [
  { key: "cartoon", label: "卡通", items: ["/crew/boss.png", "/crew/design.png", "/crew/industry.png", "/crew/mentor.png", "/crew/strategy.png", "/crew/student.png", "/crew/teacher.png", "/crew/advisor.png", ...ANIMALS] },
  { key: "male", label: "男生", items: ["/avatars/s1.jpg", "/avatars/s3.jpg", "/avatars/s5.jpg", "/avatars/competitor.jpg", "/avatars/investor.jpg", "/avatars/buyer.jpg"] },
  { key: "female", label: "女生", items: ["/avatars/s2.jpg", "/avatars/s4.jpg", "/avatars/customer.jpg", "/avatars/ethics.jpg", "/avatars/judge.jpg"] },
  { key: "mentor", label: "导师", items: ["/avatars/mentor.jpg", "/avatars/expert.jpg", "/avatars/legal.jpg", "/avatars/business.jpg", "/avatars/industry.jpg"] },
];

/** 图片头像（预设图片路径或上传的 data URL）；否则是 emoji */
export const isImgAv = (v: string) => v.startsWith("/") || v.startsWith("data:");

export function readAv(): string {
  try { return localStorage.getItem(AV_KEY) || ""; } catch { return ""; }
}
export function saveAv(v: string) {
  try { localStorage.setItem(AV_KEY, v); } catch { /* 存储满或被禁用时只在本页生效 */ }
  window.dispatchEvent(new CustomEvent(AV_EVENT, { detail: v }));
}
