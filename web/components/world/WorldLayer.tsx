"use client";
// 全站共享的 3D 世界（挂在根布局里，换页不重建）：按当前路由切换场景，镜头平滑飞过去。
//   /park 白天园区（可点击）· /course、/studio 园区全景 · /course/[n] 推近该次课所在阶段的楼 · /me/archive 荣誉馆
//   /teacher、/teacher/live、/teacher/ring 夜晚园区 + 星环 · /admin 穹顶指挥中心
// 学生看到的楼的完成状态来自自己的成长档案；教师 / 管理员看到的是不带个人进度的园区。
// 不支持 WebGL 的电脑：world.failed = true，页面自动换成平面视图，内容照常可用。
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { world, useWorld, sceneOf } from "@/lib/worldStore";
import { STAGES, SESSIONS } from "@/lib/curriculum";
import type { ParkStage } from "@/components/campus/OpcPark3D";

const OpcPark3D = dynamic(() => import("@/components/campus/OpcPark3D"), { ssr: false });

type StageState = { key: string; status: "done" | "doing" | "todo" };

function toStages(states: StageState[]): ParkStage[] {
  return STAGES.map((s) => {
    const list = SESSIONS.filter((x) => x.stage === s.key);
    return { key: s.key, no: s.no, label: s.label, icon: s.icon, color: s.color, status: states.find((x) => x.key === s.key)?.status || "todo", sessions: `第 ${list[0].no}${list.length > 1 ? `–${list[list.length - 1].no}` : ""} 次课` };
  });
}

export default function WorldLayer() {
  const path = usePathname() || "";
  const cfg = sceneOf(path);
  const ws = useWorld();
  const [data, setData] = useState<{ stages: ParkStage[]; honors: number; me: boolean } | null>(null);

  // 学生：读成长档案；其他角色：不带个人进度。进入园区或档案时刷新一次
  useEffect(() => {
    if (!cfg) return;
    let alive = true;
    (async () => {
      try {
        const me = await fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json());
        const student = me?.user && me?.profile?.role !== "teacher" && me?.profile?.role !== "admin";
        if (student) {
          const a = await fetch("/api/me/archive", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null));
          if (alive && a) { setData({ stages: toStages(a.stages), honors: (a.awards || []).filter((x: { status: string }) => x.status === "confirmed").length, me: true }); return; }
        }
        if (alive) setData({ stages: toStages([]), honors: 0, me: false });
      } catch { if (alive) setData({ stages: toStages([]), honors: 0, me: false }); }
    })();
    return () => { alive = false; };
  }, [path === "/park" || path === "/me/archive" ? path : !!cfg]); // eslint-disable-line react-hooks/exhaustive-deps

  // 离开园区页时收起选中的楼
  useEffect(() => { if (path !== "/park" && ws.selected) world.set({ selected: null, mode: "top" }); }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  // 2026-12-03 简化：3D 园区只在 /park 本页出现；其他页面统一用深空星环夜空背景，减少干扰
  if (!cfg || !cfg.interactive || !data || ws.failed) return null;
  return (
    <div aria-hidden={!cfg.interactive} className="world-layer" style={{ position: "fixed", inset: 0, zIndex: 0 }}>
      <OpcPark3D stages={data.stages} honors={data.honors} scene={cfg.scene} interactive={cfg.interactive} showMe={data.me}
        selected={cfg.interactive ? ws.selected : null} mode={cfg.interactive ? ws.mode : "top"}
        onPick={(k) => world.set({ selected: k })} onFail={() => world.set({ failed: true })} />
    </div>
  );
}
