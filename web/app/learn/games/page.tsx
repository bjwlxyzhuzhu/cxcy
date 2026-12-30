"use client";
// 课堂游戏。《真相工厂》可联机、记录入库（见 truth-factory/page.tsx）；
// 另两套是省级精品课件配套的离线 H5 游戏（纯静态，放在 public/games 下），分数只存在学生本机浏览器。都不计分。
import { useState } from "react";
import Link from "next/link";
import LearnChrome from "../LearnChrome";
import { Section, C, btn, tint } from "@/components/ui/kit";

const GAMES = [
  { href: "/games/h5-camp/index.html", name: "H5 闯关训练营", color: C.accent,
    d: "10 个小游戏：机会雷达、用户画像配对、商业画布拼图、竞品定位矩阵、AI 伦理守门员、成本收益模拟器、问卷修正工坊、知识产权快判、区域产业地图、路演答辩急救。",
    use: "课前预习做 1–2 个；课堂按小组 PK；课后把错题对回课程笔记。" },
  { href: "/games/card-quest/index.html", name: "卡牌闯关", color: C.orange,
    d: "8 个课程关卡 × 16 张行动卡：从机会识别、用户调研、商业画布、AI 工具，到大创申报、路演和商业闭环。每关选对关键行动，60 分解锁下一关。",
    use: "小组讨论后出牌，提交后复盘：哪些行动是关键证据，哪些过早或偏题。适合路演前快速诊断证据链。" },
];

export default function GamesPage() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <LearnChrome title="课堂游戏" subtitle="手机电脑都能玩 · 不计入成绩">
      <div style={{ display: "grid", gap: 16 }}>
        <Section title={<span style={{ color: C.primary }}>真相工厂</span>}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 20, alignItems: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/games/truth-factory/cover.webp" alt="真相工厂：五个角色站在工厂里" style={{ width: "100%", borderRadius: 12, display: "block" }} />
            <div>
              <p style={{ margin: "0 0 8px", fontSize: 15, lineHeight: 1.75 }}>四对一追逃。四个人破解证据机、把证据拼成一句有依据的话，一个人扮演干扰者捣乱。练的是分清事实、意见和猜测，分清先后和因果。单人能玩，也能五人一组联机。</p>
              <p style={{ margin: "0 0 14px", fontSize: 14.5, lineHeight: 1.7, color: "var(--mut)", background: tint(C.primary, 7), padding: "8px 12px", borderRadius: 8 }}>课堂用法：讲“真实验证与证据”前后各玩一局，用老师大屏看全班最容易错在哪一类，再讨论 3 分钟。</p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <a style={btn("primary")} href="/games/truth-factory/index.html" target="_blank" rel="noopener">开始玩</a>
                <Link style={btn("ghost")} href="/learn/games/truth-factory">学习记录与老师大屏</Link>
              </div>
            </div>
          </div>
        </Section>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(340px,1fr))", gap: 16 }}>
          {GAMES.map((g) => (
            <Section key={g.href} title={<span style={{ color: g.color }}>{g.name}</span>}>
              <p style={{ margin: "0 0 8px", fontSize: 15, lineHeight: 1.75 }}>{g.d}</p>
              <p style={{ margin: "0 0 14px", fontSize: 14.5, lineHeight: 1.7, color: "var(--mut)", background: tint(g.color, 7), padding: "8px 12px", borderRadius: 8 }}>课堂用法：{g.use}</p>
              <div style={{ display: "flex", gap: 10 }}>
                <button style={btn("primary")} onClick={() => setOpen(g.href)}>在本页打开</button>
                <a style={btn("ghost")} href={g.href} target="_blank" rel="noopener">新窗口全屏（投屏用）</a>
              </div>
            </Section>
          ))}
        </div>
        {open && (
          <Section title={GAMES.find((g) => g.href === open)?.name} extra={<button style={btn("ghost")} onClick={() => setOpen(null)}>收起</button>}>
            <iframe src={open} title="课堂游戏" style={{ width: "100%", height: "78vh", border: "1px solid var(--line)", borderRadius: 10, background: "#fff" }} />
          </Section>
        )}
      </div>
    </LearnChrome>
  );
}
