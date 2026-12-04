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
  // 教师侧栏：日常上课 → 设课与名单 → 看成长 → 展台；“作品与获奖审核”固定放最后。不常用的放到底部“更多”。
  teacher: {
    items: [
      { href: "/teacher", label: "班级总览", icon: "home" },
      { href: "/teacher/live", label: "课堂大屏", icon: "screen" },
      { href: "/admin?tab=terms", label: "学期 · 课表 · 名单", icon: "calendar", hard: true },
      { href: "/admin?tab=growth", label: "学生成长与督导", icon: "chart", hard: true },
      { href: "/teacher/showcase", label: "作品展台", icon: "layers" },
      { href: "/admin?tab=review", label: "作品与获奖审核", icon: "award", hard: true },
    ],
    more: [
      { href: "/teacher/ring", label: "星环开场", icon: "planet" },
      { href: "/works", label: "作品广场", icon: "grid" },
      { href: "/galaxy", label: "星系展示模式", icon: "planet" },
    ],
  },
  // 管理员侧栏：原来 11 项合并为 7 项（同类功能放进一个栏目，栏目内再分小标签）
  admin: {
    items: [
      { href: "/admin?tab=terms", label: "学期 · 课表 · 名单", icon: "calendar", hard: true },
      { href: "/teacher", label: "班级总览", icon: "home" },
      { href: "/teacher/live", label: "课堂大屏", icon: "screen" },
      { href: "/admin?tab=growth", label: "学生成长与督导", icon: "chart", hard: true },
      { href: "/admin?tab=record", label: "教学记录与成果", icon: "book", hard: true },
      { href: "/admin?tab=system", label: "账号与系统", icon: "cpu", hard: true },
      { href: "/admin?tab=review", label: "作品与获奖审核", icon: "award", hard: true },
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
