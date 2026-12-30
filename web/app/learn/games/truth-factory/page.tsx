"use client";
// 《真相工厂》入口与学习记录：学生看自己的变化，教师开大屏、按班看记录、导出表格。
import { useCallback, useEffect, useState } from "react";
import LearnChrome from "../../LearnChrome";
import { Section, Stat, StatRow, Empty, Bars, Insight, C, btn } from "@/components/ui/kit";

const GAME = "/games/truth-factory/index.html";
type Row = { uid: string; name: string; student_no: string; g: string; n: number; first: number; last: number; crack: number; save: number; k: [number, number][]; weak: number };
type Data = { teacher: boolean; abilities: string[]; mine?: Row | null; cls?: string; classes?: string[]; rows?: Row[]; error?: string };
const pct = ([a, b]: [number, number]) => (b ? Math.round((a / b) * 100) : 0);
const cell = { padding: "10px 8px", borderTop: "1px solid var(--line)", whiteSpace: "nowrap" as const };

export default function TruthFactoryPage() {
  const [d, setD] = useState<Data | null>(null);
  const [cls, setCls] = useState("");
  const load = useCallback((c: string) => {
    fetch("/api/learn/truth-factory?class=" + encodeURIComponent(c), { cache: "no-store" }).then((r) => r.json())
      .then((x: Data) => { setD(x); if (x.cls) setCls(x.cls); }).catch(() => setD({ teacher: false, abilities: [], error: "记录暂时读不出来，请刷新再试" }));
  }, []);
  useEffect(() => { load(""); }, [load]);
  const q = cls ? "&class=" + encodeURIComponent(cls) : "";
  const rows = d?.rows || [], m = d?.mine;
  const all = (d?.abilities || []).map((label, i) => ({ label, value: pct(rows.reduce<[number, number]>((s, r) => [s[0] + r.k[i][0], s[1] + r.k[i][1]], [0, 0])), seen: rows.some((r) => r.k[i][1]) }));
  const low = all.filter((x) => x.seen).sort((a, b) => a.value - b.value)[0];
  return (
    <LearnChrome title="真相工厂" subtitle="四对一追逃，分清事实、意见和猜测 · 约 5 分钟一局 · 不计入成绩">
      <div style={{ display: "grid", gap: 16 }}>
        <Section>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 20, alignItems: "center" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/games/truth-factory/cover.webp" alt="真相工厂：五个角色站在工厂里" style={{ width: "100%", borderRadius: 12, display: "block" }} />
            <div>
              <p style={{ margin: "0 0 14px", fontSize: 16, lineHeight: 1.8 }}>四个人潜进工厂破解证据机，一个人扮演干扰者捣乱。答对判断题拿到证据，再拼成一句有依据的话，大门才会开。一个人可以和电脑队友玩，也可以五人一组联机。</p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <a style={btn("primary")} href={GAME} target="_blank" rel="noopener">开始玩</a>
                {d?.teacher && <a style={btn("ghost")} href={`${GAME}?screen${q}`} target="_blank" rel="noopener">打开老师大屏</a>}
              </div>
              {d?.teacher && <p style={{ margin: "14px 0 0", fontSize: 14.5, lineHeight: 1.7, color: "var(--mut)" }}>课堂用法：投出大屏；学生在这一页点“开始玩”，选“小组联机”和本组组号，各选一个角色就能开局。打完看大屏上最容易错的一类，讨论 3 分钟。</p>}
            </div>
          </div>
        </Section>
        {d?.error && <Section><Empty>{d.error === "未登录" ? "登录后可以联机，也能看到自己的记录。" : d.error}</Empty></Section>}
        {d && !d.error && !d.teacher && (m ? (
          <>
            <StatRow>
              <Stat label="玩过" value={m.n} unit="局" />
              <Stat label="第一局正确率" value={m.first} unit="%" color={C.mut} />
              <Stat label="最近一局正确率" value={m.last} unit="%" color={C.ok} note={m.last > m.first ? `比第一局高 ${m.last - m.first} 个百分点` : undefined} />
              <Stat label="拿到证据" value={m.crack} unit="份" color={C.orange} />
            </StatRow>
            <Section title="四种求真能力">
              <Insight>{m.weak >= 0 ? `最该再练的是“${d.abilities[m.weak]}”` : "遇到过的题答得都不错，可以换个角色试试"}</Insight>
              <Bars unit="%" data={d.abilities.map((label, i) => ({ label, value: pct(m.k[i]), color: C.chart[i], seen: m.k[i][1] })).filter((x) => x.seen)} />
              {m.k.some((x) => !x[1]) && <p style={{ margin: "10px 0 0", fontSize: 14.5, color: "var(--mut)" }}>还没遇到的题：{d.abilities.filter((_, i) => !m.k[i][1]).join("、")}</p>}
            </Section>
          </>
        ) : <Section title="我的记录"><Empty>还没有记录。玩完一局，这里会显示你的正确率和最该再练的地方。</Empty></Section>)}
        {d?.teacher && !d.error && (
          <Section title="全班学习记录" extra={<>
            {(d.classes?.length || 0) > 1 && <select aria-label="选择班级" value={cls} onChange={(e) => { setCls(e.target.value); load(e.target.value); }} style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", fontSize: 15 }}>{d.classes!.map((x) => <option key={x} value={x}>{x}</option>)}</select>}
            <button style={btn("ghost")} onClick={() => load(cls)}>刷新</button>
            {rows.length > 0 && <a style={btn("ghost")} href={`/api/learn/truth-factory?csv=1${q}`}>导出表格</a>}
          </>}>
            {rows.length ? (
              <>
                {low && <Insight>{`${rows.length} 名同学玩过，全班最弱的是“${low.label}”，答对 ${low.value}%`}</Insight>}
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 15, textAlign: "left" }}>
                    <thead><tr>{["学号", "姓名", "组", "局数", "第一局", "最近一局", "拿到证据", "救出队友", "最该再练的"].map((h) => <th key={h} style={{ padding: "8px", color: "var(--mut)", fontWeight: 600, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
                    <tbody>{rows.map((r) => (
                      <tr key={r.uid}>
                        <td style={cell}>{r.student_no}</td><td style={{ ...cell, fontWeight: 700 }}>{r.name}</td><td style={cell}>{r.g}</td><td style={cell}>{r.n}</td><td style={cell}>{r.first}%</td>
                        <td style={{ ...cell, fontWeight: 700 }}>{r.last}%{r.last > r.first ? " ↑" : r.last < r.first ? " ↓" : ""}</td><td style={cell}>{r.crack}</td><td style={cell}>{r.save}</td><td style={cell}>{r.weak < 0 ? "都不错" : d.abilities[r.weak]}</td>
                      </tr>))}</tbody>
                  </table>
                </div>
              </>
            ) : <Empty>{cls ? `${cls}还没有人玩过。` : "还没有学生玩过。"}学生登录平台后玩，记录会自动出现在这里。</Empty>}
          </Section>
        )}
      </div>
    </LearnChrome>
  );
}
