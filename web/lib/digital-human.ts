import "server-only";
// 教师数字分身（右侧常驻）：直接接任课教师自己站点上的数字人（头像 + /api/chat 流式对话）。
// 站点地址只从环境变量读，代码里不写域名：
//   DIGITAL_HUMAN_URL=https://你的数字人站点        （不填则不显示数字人）
//   DIGITAL_HUMAN_AVATAR=/portal-assets/avatar-1.webp （头像在该站点上的路径，可不填）
// 浏览器只和本平台通信，由服务器转发，避免跨域；界面不显示教师真实姓名。
export function digitalHumanBase(): string {
  return (process.env.DIGITAL_HUMAN_URL || "").trim().replace(/\/+$/, "");
}
export function digitalHumanAvatarPath(): string {
  const p = (process.env.DIGITAL_HUMAN_AVATAR || "/portal-assets/avatar-1.webp").trim();
  return p.startsWith("/") ? p : `/${p}`;
}
