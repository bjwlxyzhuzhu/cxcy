import type { Metadata } from "next";
import "./globals.css";
import DailyBonus from "@/components/DailyBonus";
import WorldLayer from "@/components/world/WorldLayer";
import FontScale from "@/components/ui/FontScale";

export const metadata: Metadata = {
  title: "双创AI星际 · 创赛智能搭子",
  description: "创新创业教育 × 比赛 × AI 工具应用 —— 一群懂创赛的智能搭子",
  icons: { icon: "/logo.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" className="big" suppressHydrationWarning>
      <head>
        {/* 默认评审大字；本机选过“标准字号”的在首屏前切回，避免闪烁 */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('ui-font')==='normal')document.documentElement.classList.remove('big')}catch(e){}" }} />
      </head>
      <body suppressHydrationWarning><WorldLayer /><div style={{ position: "relative", zIndex: 1 }}>{children}</div><DailyBonus /><FontScale /></body>
    </html>
  );
}
