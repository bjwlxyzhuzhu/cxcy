"use client";
// 登录页左侧动效：星环中心是项目本体，6 个智能体沿轨道运转，
// 不停把“任务包”送进核心、核心再把“已认证”回传——表现“AI 执行、人判断”的自动工作流。纯 canvas，无外部资源。
import { useEffect, useRef } from "react";

// 每个智能体是一颗星球（程序绘制的天体表面），星球正面是对应角色的头像
type Kind = "gas" | "rock" | "ice" | "lava" | "ring" | "terra";
const AGENTS: { name: string; sub: string; c: string; img: string; kind: Kind; base: [string, string, string] }[] = [
  { name: "小创", sub: "课程助手", c: "#8B7BFF", img: "/crew/boss.png", kind: "ring", base: ["#2B1F6B", "#6A57D8", "#B9A8FF"] },
  { name: "数字用户", sub: "模拟访谈", c: "#38D6FF", img: "/avatars/customer.jpg", kind: "terra", base: ["#0B3B66", "#1E7FB8", "#4FD1A5"] },
  { name: "评委团", sub: "质询", c: "#FF8BD1", img: "/avatars/judge.jpg", kind: "gas", base: ["#5A1840", "#B2457E", "#F2A5C8"] },
  { name: "本体引擎", sub: "起草本体", c: "#7EE2A8", img: "/crew/strategy.png", kind: "ice", base: ["#1C4E4A", "#58B8A0", "#D8FFF1"] },
  { name: "作品体检", sub: "风险提示", c: "#FFB86B", img: "/crew/design.png", kind: "lava", base: ["#3A1408", "#B4471A", "#FFB86B"] },
  { name: "学情分析", sub: "下一步建议", c: "#6FA8FF", img: "/crew/advisor.png", kind: "rock", base: ["#2A3350", "#5D6B92", "#A8B6DA"] },
];

/** 生成一张可横向循环的星球表面纹理（宽 = 2 × 高） */
function surface(kind: Kind, base: [string, string, string], h: number) {
  const cv = document.createElement("canvas"); cv.width = h * 2; cv.height = h;
  const g = cv.getContext("2d")!; const w = cv.width;
  let seed = kind.length * 977 + h;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = base[1]; g.fillRect(0, 0, w, h);
  if (kind === "gas" || kind === "ring") {
    // 气态巨行星：横向色带 + 风暴眼
    for (let y = 0; y < h; y += 2) {
      const v = Math.sin(y * 0.21) + Math.sin(y * 0.07 + 1.3) * 0.8 + (rnd() - 0.5) * 0.4;
      g.fillStyle = v > 0.6 ? base[2] : v < -0.5 ? base[0] : base[1];
      g.globalAlpha = 0.55; g.fillRect(0, y, w, 2);
    }
    g.globalAlpha = 0.7; g.fillStyle = base[0];
    g.beginPath(); g.ellipse(w * 0.3, h * 0.62, h * 0.16, h * 0.08, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(w * 0.3 + w / 2, h * 0.62, h * 0.16, h * 0.08, 0, 0, Math.PI * 2); g.fill();
  } else if (kind === "rock" || kind === "lava") {
    // 岩质 / 熔岩：陨石坑或发光裂纹
    for (let k = 0; k < 26; k++) {
      const x = rnd() * w / 2, y = rnd() * h, r = rnd() * h * 0.12 + 2;
      for (const dx of [0, w / 2]) {
        if (kind === "rock") {
          g.globalAlpha = 0.5; g.fillStyle = base[0]; g.beginPath(); g.arc(x + dx, y, r, 0, Math.PI * 2); g.fill();
          g.globalAlpha = 0.35; g.strokeStyle = base[2]; g.lineWidth = 1; g.beginPath(); g.arc(x + dx - 0.6, y - 0.6, r, Math.PI, Math.PI * 1.7); g.stroke();
        } else {
          g.globalAlpha = 0.85; g.strokeStyle = base[2]; g.lineWidth = rnd() * 2 + 0.6;
          g.beginPath(); g.moveTo(x + dx, y); g.lineTo(x + dx + (rnd() - 0.5) * h * 0.5, y + (rnd() - 0.5) * h * 0.4); g.stroke();
        }
      }
    }
  } else {
    // 冰质 / 类地：大块陆地或冰盖 + 云带
    for (let k = 0; k < 14; k++) {
      const x = rnd() * w / 2, y = rnd() * h, rx = rnd() * h * 0.28 + 4, ry = rx * (0.4 + rnd() * 0.5);
      for (const dx of [0, w / 2]) { g.globalAlpha = 0.7; g.fillStyle = kind === "terra" ? base[2] : base[0]; g.beginPath(); g.ellipse(x + dx, y, rx, ry, rnd() * 3, 0, Math.PI * 2); g.fill(); }
    }
    g.globalAlpha = 0.5; g.fillStyle = kind === "ice" ? base[2] : "#ffffff";
    g.fillRect(0, 0, w, h * 0.1); g.fillRect(0, h * 0.9, w, h * 0.1);
  }
  g.globalAlpha = 1;
  return cv;
}

type Pulse = { from: number; t: number; speed: number; back: boolean };
type Star = { x: number; y: number; r: number; tw: number };

export default function LoginOrbit() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const g = cv.getContext("2d"); if (!g) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let W = 0, H = 0, dpr = 1, raf = 0;
    let stars: Star[] = [];
    const pulses: Pulse[] = [];
    const log: { text: string; c: string; at: number }[] = [];
    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = cv.clientWidth; H = cv.clientHeight;
      cv.width = W * dpr; cv.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: Math.round((W * H) / 5000) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 1.3 + 0.2, tw: Math.random() * 6 }));
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(cv);
    const TEX = AGENTS.map((a) => surface(a.kind, a.base, 128));
    const IMG = AGENTS.map((a) => { const im = new Image(); im.src = a.img; return im; });

    const ACT = ["起草访谈提纲", "生成用户画像", "提出 3 个质询", "抽取本体对象", "发现 1 个风险", "推送下一步"];
    let lastSpawn = 0;
    const t0 = performance.now();

    const frame = (now: number) => {
      const t = (now - t0) / 1000;
      g.clearRect(0, 0, W, H);
      const cx = W * 0.5, cy = H * 0.5;
      const R = Math.min(W, H) * 0.34;

      // 星空
      for (const s of stars) {
        g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.3 + s.tw);
        g.fillStyle = "#fff"; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;

      // 核心光晕
      const halo = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.9);
      halo.addColorStop(0, "rgba(139,123,255,.45)"); halo.addColorStop(0.45, "rgba(56,214,255,.12)"); halo.addColorStop(1, "rgba(56,214,255,0)");
      g.fillStyle = halo; g.beginPath(); g.arc(cx, cy, R * 0.9, 0, Math.PI * 2); g.fill();

      // 三层倾斜星环
      const ring = (rx: number, ry: number, rot: number, a: number, dash: number[]) => {
        g.save(); g.translate(cx, cy); g.rotate(rot);
        g.setLineDash(dash); g.lineDashOffset = -t * 30;
        const grd = g.createLinearGradient(-rx, 0, rx, 0); grd.addColorStop(0, `rgba(139,123,255,${a})`); grd.addColorStop(1, `rgba(56,214,255,${a})`);
        g.strokeStyle = grd; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.stroke(); g.restore();
      };
      ring(R * 1.18, R * 0.42, -0.35 + t * 0.02, 0.35, [2, 10]);
      ring(R, R * 0.36, -0.35, 0.75, []);
      ring(R * 0.62, R * 0.62, t * 0.15, 0.25, [4, 14]);

      // 智能体位置（沿主星环椭圆运转）
      const pos = AGENTS.map((_, i) => {
        const a = t * 0.18 + (i / AGENTS.length) * Math.PI * 2;
        const x0 = Math.cos(a) * R, y0 = Math.sin(a) * R * 0.36, rot = -0.35;
        return { x: cx + x0 * Math.cos(rot) - y0 * Math.sin(rot), y: cy + x0 * Math.sin(rot) + y0 * Math.cos(rot), depth: Math.sin(a) };
      });

      // 派发任务包：智能体 → 核心，再回传“已认证”
      if (!reduce && t - lastSpawn > 0.55) {
        lastSpawn = t;
        const i = Math.floor(Math.random() * AGENTS.length);
        pulses.push({ from: i, t: 0, speed: 0.55 + Math.random() * 0.3, back: false });
        log.unshift({ text: `${AGENTS[i].name} · ${ACT[i]}`, c: AGENTS[i].c, at: t }); log.length = Math.min(log.length, 4);
      }
      for (let k = pulses.length - 1; k >= 0; k--) {
        const p = pulses[k]; p.t += 0.016 * p.speed;
        const a = pos[p.from];
        const [sx, sy, ex, ey] = p.back ? [cx, cy, a.x, a.y] : [a.x, a.y, cx, cy];
        // 连线
        g.strokeStyle = p.back ? "rgba(126,226,168,.25)" : `${AGENTS[p.from].c}40`; g.lineWidth = 1; g.setLineDash([]);
        g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo((sx + ex) / 2, Math.min(sy, ey) - 40, ex, ey); g.stroke();
        // 光点（沿二次曲线）
        const u = p.t, mx = (sx + ex) / 2, my = Math.min(sy, ey) - 40;
        const px = (1 - u) * (1 - u) * sx + 2 * (1 - u) * u * mx + u * u * ex;
        const py = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * my + u * u * ey;
        const col = p.back ? "#7EE2A8" : AGENTS[p.from].c;
        const gl = g.createRadialGradient(px, py, 0, px, py, 10); gl.addColorStop(0, col); gl.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gl; g.beginPath(); g.arc(px, py, 10, 0, Math.PI * 2); g.fill();
        if (p.t >= 1) { if (p.back) pulses.splice(k, 1); else { p.back = true; p.t = 0; } }
      }

      // 核心：项目本体
      const pr = R * 0.2 + Math.sin(t * 2) * 2;
      const core = g.createRadialGradient(cx - pr * 0.3, cy - pr * 0.3, 0, cx, cy, pr);
      core.addColorStop(0, "#ffffff"); core.addColorStop(0.35, "#B7ABFF"); core.addColorStop(1, "#5B4BDB");
      g.fillStyle = core; g.beginPath(); g.arc(cx, cy, pr, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, pr + 8 + Math.sin(t * 3) * 3, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#0b0c26"; g.font = `700 ${Math.max(12, pr * 0.34)}px system-ui,"Microsoft YaHei",sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("项目本体", cx, cy);

      // 智能体节点（后面的先画）
      const order = pos.map((p, i) => ({ ...p, i })).sort((a, b) => a.depth - b.depth);
      for (const p of order) {
        const ag = AGENTS[p.i], s = 0.78 + (p.depth + 1) * 0.16;
        const r = 42 * s;
        // 大气辉光
        const gl = g.createRadialGradient(p.x, p.y, r * 0.8, p.x, p.y, r * 1.9); gl.addColorStop(0, ag.c + "88"); gl.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = gl; g.beginPath(); g.arc(p.x, p.y, r * 1.9, 0, Math.PI * 2); g.fill();
        // 光环（背面一半）
        const ringBack = ag.kind === "ring";
        if (ringBack) { g.save(); g.translate(p.x, p.y); g.rotate(-0.4); g.strokeStyle = ag.base[2] + "99"; g.lineWidth = 3 * s; g.beginPath(); g.ellipse(0, 0, r * 1.7, r * 0.45, 0, Math.PI, Math.PI * 2); g.stroke(); g.restore(); }
        // 星球表面：纹理横向缓慢自转
        g.save(); g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.clip();
        const tex = TEX[p.i], tw = r * 4, off = ((t * 6 * (p.i % 2 ? 1 : -1)) % (tw / 2) + tw / 2) % (tw / 2);
        g.drawImage(tex, p.x - r - off, p.y - r, tw, r * 2);
        if (ag.kind === "lava") { g.globalAlpha = 0.25 + 0.15 * Math.sin(t * 2 + p.i); g.fillStyle = "#FF7A2A"; g.fillRect(p.x - r, p.y - r, r * 2, r * 2); g.globalAlpha = 1; }
        // 明暗：左上受光、右下背光
        const sh = g.createRadialGradient(p.x - r * 0.45, p.y - r * 0.45, r * 0.1, p.x, p.y, r * 1.05);
        sh.addColorStop(0, "rgba(255,255,255,.28)"); sh.addColorStop(0.55, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,8,.78)");
        g.fillStyle = sh; g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        g.restore();
        g.strokeStyle = ag.c + "cc"; g.lineWidth = 1.2; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.stroke();
        // 角色头像：嵌在星球正面的圆窗里
        const im = IMG[p.i], ir = r * 0.5;
        if (im.complete && im.naturalWidth) {
          g.save(); g.beginPath(); g.arc(p.x, p.y, ir, 0, Math.PI * 2); g.clip();
          g.drawImage(im, p.x - ir, p.y - ir, ir * 2, ir * 2); g.restore();
        }
        g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.6; g.beginPath(); g.arc(p.x, p.y, ir, 0, Math.PI * 2); g.stroke();
        // 光环（前面一半，压在星球上）
        if (ringBack) { g.save(); g.translate(p.x, p.y); g.rotate(-0.4); g.strokeStyle = ag.base[2] + "cc"; g.lineWidth = 3 * s; g.beginPath(); g.ellipse(0, 0, r * 1.7, r * 0.45, 0, 0, Math.PI); g.stroke(); g.restore(); }
        // 运转指示：小弧线绕星球转
        g.strokeStyle = ag.c; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, r + 6, t * 3 + p.i, t * 3 + p.i + 1.2); g.stroke();
        g.globalAlpha = 0.6 + (p.depth + 1) * 0.2;
        g.fillStyle = "#EEF1FF"; g.font = `700 ${13 * s}px system-ui,"Microsoft YaHei",sans-serif`; g.fillText(ag.name, p.x, p.y + r + 16);
        g.fillStyle = "#B4BADF"; g.font = `${11 * s}px system-ui,"Microsoft YaHei",sans-serif`; g.fillText(ag.sub, p.x, p.y + r + 31);
        g.globalAlpha = 1;
      }

      // 左下角运行日志（像监控画面）
      g.textAlign = "left"; g.textBaseline = "alphabetic";
      log.forEach((l, k) => {
        const age = t - l.at;
        g.globalAlpha = Math.max(0, 1 - k * 0.22) * Math.min(1, age * 4);
        g.fillStyle = l.c; g.font = `600 12.5px Consolas,monospace`;
        g.fillText(`▸ ${l.text}  →  待人认证`, 28, H - 34 - k * 20);
      });
      g.globalAlpha = 1;
      g.fillStyle = "rgba(180,186,223,.7)"; g.font = "11px Consolas,monospace";
      g.textAlign = "right"; g.fillText(`AGENTS ONLINE ${AGENTS.length}/${AGENTS.length}   ●  LIVE`, W - 28, 34);

      if (!reduce) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} aria-label="智能体在星环上自动工作的动画" style={{ width: "100%", height: "100%", display: "block" }} />;
}
