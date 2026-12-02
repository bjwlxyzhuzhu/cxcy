// 共享 3D 世界的状态（浏览器端，纯数据，无第三方库）。
// 全站只有一块 three.js 画布（components/world/WorldLayer.tsx，挂在根布局里，换页不重建），
// 页面通过这里告诉世界“现在看哪儿”，园区页通过这里接收“点了哪栋楼”。
import { useEffect, useState } from "react";
import { SESSIONS } from "./curriculum";

export type WorldScene =
  | { kind: "park" }                  // 白天园区全景
  | { kind: "building"; key: string } // 推近某一阶段的楼，屋顶掀开
  | { kind: "hall" }                  // 荣誉馆（成长档案）
  | { kind: "night" }                 // 夜晚园区，星环悬浮在穹顶上空（教师上课）
  | { kind: "command" };              // 穹顶内的指挥中心（管理后台）
export type WorldMode = "top" | "tour" | "night";
type State = { selected: string | null; mode: WorldMode; failed: boolean; ready: boolean };

let state: State = { selected: null, mode: "top", failed: false, ready: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const world = {
  get: () => state,
  set(p: Partial<State>) { state = { ...state, ...p }; emit(); },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};

export function useWorld() {
  const [s, setS] = useState(state);
  useEffect(() => world.subscribe(() => setS(world.get())), []);
  return s;
}

/** 哪些页面带 3D 世界背景（其余页面不挂载画布）。返回 null = 不显示世界 */
export function sceneOf(path: string): { scene: WorldScene; interactive: boolean } | null {
  if (path === "/park") return { scene: { kind: "park" }, interactive: true };
  if (path === "/course") return { scene: { kind: "park" }, interactive: false };
  const m = /^\/course\/(\d+)$/.exec(path);
  if (m) { const s = SESSIONS.find((x) => x.no === Number(m[1])); return { scene: s ? { kind: "building", key: s.stage } : { kind: "park" }, interactive: false }; }
  if (path === "/me/archive") return { scene: { kind: "hall" }, interactive: false };
  if (path === "/works") return { scene: { kind: "hall" }, interactive: false };
  if (path === "/guide") return { scene: { kind: "park" }, interactive: false };
  if (path === "/agents") return { scene: { kind: "night" }, interactive: false };
  if (path === "/studio") return { scene: { kind: "park" }, interactive: false };
  if (path === "/teacher/ring" || path === "/teacher" || path === "/teacher/live" || path === "/teacher/showcase") return { scene: { kind: "night" }, interactive: false };
  if (path === "/admin") return { scene: { kind: "command" }, interactive: false };
  return null;
}
/** 页面内容使用 HUD（深色玻璃面板）主题的路由 */
export const isHudRoute = (path: string) => !!sceneOf(path);
