// 全站导航配置（侧栏）。管理后台的标签按钮会去掉侧栏里已有的项，避免同一功能出现两处。
export type Role = "student" | "teacher" | "admin" | "guest";
export type Item = { href: string; label: string; icon: string; hard?: boolean };
export const NAV: Record<Role, { items: Item[]; more: Item[] }> = {
  student: {
    items: [
      { href: "/today", label: "今天", icon: "sun" },
      { href: "/studio", label: "我的项目", icon: "folder" },
      { href: "/course", label: "课程", icon: "book" },
      { href: "/works", label: "作品广场", icon: "grid" },
      { href: "/me/archive", label: "成长档案", icon: "trend" },
    ],
    more: [
      { href: "/park", label: "3D 创业园区", icon: "home" },
      { href: "/guide", label: "操作指南", icon: "help" },
    ],
  },
  teacher: {
    items: [
      { href: "/teacher", label: "班级总览", icon: "home" },
      { href: "/teacher/ring", label: "星环开场", icon: "planet" },
      { href: "/teacher/live", label: "课堂大屏", icon: "screen" },
      { href: "/teacher/showcase", label: "作品展台", icon: "award" },
      { href: "/works", label: "作品广场", icon: "grid" },
      { href: "/admin?tab=growth", label: "成长报告", icon: "chart", hard: true },
      { href: "/admin?tab=terms", label: "学期与课程", icon: "calendar", hard: true },
    ],
    more: [{ href: "/galaxy", label: "星系展示模式", icon: "planet" }],
  },
  admin: {
    items: [
      { href: "/admin?tab=terms", label: "学期与课程", icon: "calendar", hard: true },
      { href: "/admin?tab=roster", label: "名单导入", icon: "users", hard: true },
      { href: "/admin?tab=growth", label: "学生成长报告", icon: "chart", hard: true },
      { href: "/admin?tab=review", label: "作品与获奖审核", icon: "award", hard: true },
      { href: "/admin?tab=record", label: "教学记录与成果", icon: "book", hard: true },
      { href: "/admin?tab=students", label: "账号管理", icon: "users", hard: true },
      { href: "/admin?tab=interventions", label: "干预督导", icon: "help", hard: true },
      { href: "/admin?tab=knowledge", label: "知识库", icon: "layers", hard: true },
      { href: "/admin?tab=llm", label: "模型配置", icon: "cpu", hard: true },
      { href: "/teacher", label: "班级总览", icon: "home" },
      { href: "/teacher/live", label: "课堂大屏", icon: "screen" },
    ],
    more: [{ href: "/galaxy", label: "星系展示模式", icon: "planet" }],
  },
  guest: {
    items: [
      { href: "/", label: "登录", icon: "home" },
      { href: "/course", label: "课程主线", icon: "book" },
    ],
    more: [],
  },
};

/** 侧栏里已经能直达的后台标签（/admin?tab=xxx），后台页面不再重复显示这些按钮 */
export function sidebarAdminTabs(role: Role): string[] {
  const all = [...NAV[role].items, ...NAV[role].more];
  return all.map((i) => /^\/admin\?tab=(\w+)/.exec(i.href)?.[1]).filter((x): x is string => !!x);
}
