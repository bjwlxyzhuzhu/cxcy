"use client";
// 星环（Canvas 2D）——表现形式参考作者本人的“商业银行 · AI 星环”课件：
//   深色夜空；外圈是“频谱”白色刻度条 + 彩色弧段；中心是一团白色光（本班 OPC 作品）；
//   周围一团团彩色光是智能体群体与人，光丝把它们连到中心；点一团光：镜头推近、圈出该群体，由页面弹出信息卡。
// 数据约定（不演示假数据）：
//   · 外圈每根刻度条 = 一个席位，长度 = 该席位今天的学习证据 + AI 使用次数；
//   · 每团光的粒子多少、亮暗 = 这个群体今天 / 本节课真实的动作次数（为 0 时只保留暗淡轮廓）；
//   · 彩色弧段 = 生命线 9 个阶段的颜色，只作装饰分区。
import { useEffect, useRef } from "react";

export type RingCluster = { key: string; code: string; name: string; color: string; n: number };

type Pt = { x: number; y: number; s: number; ph: number; sp: number };

export default function StarRing({ clusters, core, bars, arcColors, selected, onPick }: {
  clusters: RingCluster[]; core: { label: string; n: number }; bars: number[]; arcColors: string[];
  selected: string | null; onPick: (k: string | null) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const selRef = useRef(selected); selRef.current = selected;
  const pickRef = useRef(onPick); pickRef.current = onPick;

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const g = cv.getContext("2d");
    if (!g) return;
    let W = 0, H = 0, dpr = 1;
    const resize = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(cv);

    // 伪随机（同一组数据每次画面一致）
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const cloud = (count: number, sigma: number): Pt[] => Array.from({ length: count }, () => ({ x: gauss() * sigma, y: gauss() * sigma, s: rnd() < 0.08 ? 2.2 : rnd() * 1.4 + 0.5, ph: rnd() * 6.28, sp: 1 + rnd() * 3 }));
    const coreN = Math.min(900, 260 + core.n * 70);
    const coreCloud = cloud(coreN, 34);
    const cl = clusters.map((c, i) => {
      const a = (i / clusters.length) * Math.PI * 2 - Math.PI / 2 + 0.2;
      const active = c.n > 0;
      return { ...c, a, active, pts: cloud(active ? Math.min(320, 70 + c.n * 30) : 36, active ? 16 + Math.min(14, c.n * 1.5) : 12),
        // 光丝：中心 → 群体 3 条折线 + 群体向外 2 条
        fil: Array.from({ length: 5 }, (_, k) => Array.from({ length: 7 }, () => [gauss() * (k < 3 ? 26 : 34), gauss() * (k < 3 ? 26 : 34)] as [number, number])) };
    });
    // 背景散点
    const dust = Array.from({ length: 260 }, () => ({ r: Math.sqrt(rnd()) * 0.8, a: rnd() * 6.28, s: rnd() * 1.2 + 0.3, ph: rnd() * 6.28 }));

    const view = { s: 1, x: 0, y: 0 }, goal = { s: 1, x: 0, y: 0 };
    const geom = () => { const R = Math.min(W, H) * 0.44; return { cx: W / 2, cy: H / 2 + 8, R }; };
    const posOf = (a: number) => { const { cx, cy, R } = geom(); return { x: cx + Math.cos(a) * R * 0.56, y: cy + Math.sin(a) * R * 0.56 }; };
    const toScreen = (x: number, y: number) => { const { cx, cy } = geom(); return { x: (x - cx) * view.s + cx + view.x, y: (y - cy) * view.s + cy + view.y }; };

    const onClick = (ev: MouseEvent) => {
      const r = cv.getBoundingClientRect(); const mx = ev.clientX - r.left, my = ev.clientY - r.top;
      let best: string | null = null, bd = 60;
      for (const c of cl) { const p = posOf(c.a), s = toScreen(p.x, p.y); const d = Math.hypot(s.x - mx, s.y - my); if (d < bd) { bd = d; best = c.key; } }
      const { cx, cy } = geom(); const c0 = toScreen(cx, cy);
      if (!best && Math.hypot(c0.x - mx, c0.y - my) < 60) best = "core";
      pickRef.current(best);
    };
    const onMove = (ev: MouseEvent) => {
      const r = cv.getBoundingClientRect(); const mx = ev.clientX - r.left, my = ev.clientY - r.top;
      cv.style.cursor = cl.some((c) => { const p = posOf(c.a), s = toScreen(p.x, p.y); return Math.hypot(s.x - mx, s.y - my) < 60; }) ? "pointer" : "default";
    };
    cv.addEventListener("click", onClick); cv.addEventListener("mousemove", onMove);

    const t0 = performance.now();
    let raf = 0, stopped = false;
    const draw = () => {
      if (stopped) return;
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      const t = (performance.now() - t0) / 1000;
      const { cx, cy, R } = geom();
      // 镜头：选中某团光时推近，并把它移到画面中上
      const selC = cl.find((c) => c.key === selRef.current);
      if (selC) { const p = posOf(selC.a); goal.s = 1.45; goal.x = -(p.x - cx) * 1.45 * 0.75; goal.y = -(p.y - cy) * 1.45 * 0.75 - H * 0.12; }
      else if (selRef.current === "core") { goal.s = 1.35; goal.x = 0; goal.y = -H * 0.1; }
      else { goal.s = 1; goal.x = 0; goal.y = 0; }
      view.s += (goal.s - view.s) * 0.06; view.x += (goal.x - view.x) * 0.06; view.y += (goal.y - view.y) * 0.06;

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      // 半透明夜空：底下共享 3D 世界的夜景园区隐约可见（同一个世界）
      const bg = g.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.75);
      bg.addColorStop(0, "rgba(255,255,255,.92)"); bg.addColorStop(1, "rgba(226,234,246,.94)"); // 浅色背景（评委看得清）
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.setTransform(dpr * view.s, 0, 0, dpr * view.s, dpr * (cx + view.x - cx * view.s), dpr * (cy + view.y - cy * view.s));

      // 背景散点
      for (const d of dust) { g.fillStyle = `rgba(100,116,139,${0.18 + 0.12 * Math.sin(t + d.ph)})`; g.fillRect(cx + Math.cos(d.a) * d.r * R, cy + Math.sin(d.a) * d.r * R, d.s, d.s); }
      // 内圈虚线（反向慢转）与细圈
      g.save(); g.translate(cx, cy); g.rotate(-t * 0.03);
      g.setLineDash([10, 14]); g.strokeStyle = "rgba(14,116,144,.45)"; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, R * 0.8, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      g.restore();
      g.strokeStyle = "rgba(51,65,85,.3)"; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R * 0.85, 0, Math.PI * 2); g.stroke();
      // 频谱刻度条：每根 = 一个席位
      const n = Math.max(1, bars.length), maxB = Math.max(1, ...bars);
      g.save(); g.translate(cx, cy); g.rotate(t * 0.02);
      g.lineCap = "butt"; g.lineWidth = Math.max(2, Math.min(5, (Math.PI * 2 * R * 0.9) / n * 0.3));
      for (let i = 0; i < bars.length; i++) {
        const a = (i / n) * Math.PI * 2, len = R * 0.06 + (bars[i] / maxB) * R * 0.13 * (0.9 + 0.1 * Math.sin(t * 2 + i));
        g.strokeStyle = bars[i] ? "rgba(30,41,59,.88)" : "rgba(30,41,59,.25)";
        g.beginPath(); g.moveTo(Math.cos(a) * R * 0.88, Math.sin(a) * R * 0.88); g.lineTo(Math.cos(a) * (R * 0.88 + len), Math.sin(a) * (R * 0.88 + len)); g.stroke();
      }
      g.restore();
      // 彩色弧段（9 个阶段色）
      const k = arcColors.length || 1;
      g.lineWidth = 7; g.lineCap = "round";
      for (let i = 0; i < arcColors.length; i++) {
        const a0 = (i / k) * Math.PI * 2 + t * 0.01, a1 = a0 + (Math.PI * 2) / k - 0.12;
        g.strokeStyle = arcColors[i] + "CC"; g.beginPath(); g.arc(cx, cy, R * 1.06, a0, a1); g.stroke();
      }
      // 光丝
      g.lineWidth = 1;
      for (const c of cl) {
        const p = posOf(c.a);
        c.fil.forEach((f, j) => {
          const toOut = j >= 3;
          const ex = toOut ? cx + Math.cos(c.a + (j - 3.5) * 0.35) * R * 0.84 : cx, ey = toOut ? cy + Math.sin(c.a + (j - 3.5) * 0.35) * R * 0.84 : cy;
          g.strokeStyle = c.color + (c.active ? (selRef.current === c.key ? "88" : "40") : "14");
          g.beginPath(); g.moveTo(p.x, p.y);
          f.forEach(([dx, dy], q) => { const u = (q + 1) / (f.length + 1); g.lineTo(p.x + (ex - p.x) * u + dx * Math.sin(u * Math.PI), p.y + (ey - p.y) * u + dy * Math.sin(u * Math.PI)); });
          g.lineTo(ex, ey); g.stroke();
        });
      }
      // 粒子（叠加发光）
      g.globalCompositeOperation = "source-over"; // 浅色背景上不用叠加发光，改为正常绘制
      const drawCloud = (pts: Pt[], x: number, y: number, rgb: string, base: number) => {
        const glow = g.createRadialGradient(x, y, 0, x, y, 46);
        glow.addColorStop(0, `rgba(${rgb},${base * 0.55})`); glow.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = glow; g.beginPath(); g.arc(x, y, 46, 0, Math.PI * 2); g.fill();
        for (const p of pts) { g.fillStyle = `rgba(${rgb},${base * (0.45 + 0.55 * Math.abs(Math.sin(t * p.sp + p.ph)))})`; g.fillRect(x + p.x, y + p.y, p.s, p.s); }
      };
      const hex = (h: string) => { const v = parseInt(h.slice(1), 16); return `${(v >> 16) & 255},${(v >> 8) & 255},${v & 255}`; };
      drawCloud(coreCloud, cx, cy, "30,58,138", 0.9);
      for (const c of cl) { const p = posOf(c.a); drawCloud(c.pts, p.x, p.y, hex(c.color), c.active ? 0.95 : 0.3); }
      g.globalCompositeOperation = "source-over";
      // 选中圈
      if (selC) { const p = posOf(selC.a); g.strokeStyle = selC.color; g.lineWidth = 2.5; g.beginPath(); g.arc(p.x, p.y, 52 + Math.sin(t * 3) * 3, 0, Math.PI * 2); g.stroke(); }
      // 标签：深色底 + 彩色竖条 + 英文代号（等宽）+ 中文名
      const tag = (x0: number, y: number, code: string, name: string, color: string, dim: boolean, big = false, alignRight = false, center = false) => {
        const k = document.documentElement.classList.contains("big") ? 2.3 : 1; // 评审大字：标签不小于 32px
        g.font = `700 ${(big ? 14 : 12) * k}px ui-monospace,Menlo,Consolas,monospace`; const w1 = g.measureText(code).width;
        g.font = `700 ${(big ? 17 : 14) * k}px system-ui,"PingFang SC","Microsoft YaHei",sans-serif`; const w2 = g.measureText(name).width;
        const w = w1 + w2 + 22 * k, h = (big ? 30 : 24) * k, x = center ? x0 - w / 2 : alignRight ? x0 - w : x0;
        g.fillStyle = "rgba(255,255,255,.95)"; g.fillRect(x, y - h / 2, w, h); g.strokeStyle = "rgba(148,163,184,.7)"; g.lineWidth = 1; g.strokeRect(x, y - h / 2, w, h);
        g.fillStyle = color; g.fillRect(x, y - h / 2, 3, h);
        g.globalAlpha = dim ? 0.55 : 1;
        g.font = `700 ${(big ? 14 : 12) * k}px ui-monospace,Menlo,Consolas,monospace`; g.fillStyle = color; g.fillText(code, x + 9 * k, y + 4 * k);
        g.font = `700 ${(big ? 17 : 14) * k}px system-ui,"PingFang SC","Microsoft YaHei",sans-serif`; g.fillStyle = "#0F172A"; g.fillText(name, x + 15 * k + w1, y + 5 * k);
        g.globalAlpha = 1;
      };
      for (const c of cl) { const p = posOf(c.a); const right = Math.cos(c.a) > -0.2; tag(right ? p.x + 24 : p.x - 24, p.y, c.code, c.name, c.color, !c.active, false, !right); }
      tag(cx, cy + R * 0.1, "CORE", core.label, "#1E3A8A", false, true, false, true); // 压在核心光团上，避免与外圈智能体标签重叠
    };
    draw();
    return () => { stopped = true; cancelAnimationFrame(raf); ro.disconnect(); cv.removeEventListener("click", onClick); cv.removeEventListener("mousemove", onMove); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(clusters), JSON.stringify(bars), core.n, core.label]);

  return <canvas ref={ref} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }} aria-label="星环：本班作品与智能体群体" />;
}
