"use client";
// 智能体与数据治理说明（学生、教师都可看）：平台里有哪些教学智能体、在哪些课次和环节用、能做什么不能做什么，
// 以及数据治理、学术诚信、安全合规的具体安排。数字全部是全平台的真实汇总计数，不含个人信息。
// 对标第 8 赛道：“依托生成式人工智能技术建设并运用教学智能体开展教学”的证明材料可直接截取本页。
import { useEffect, useState } from "react";
import Link from "next/link";
import LearnChrome from "../learn/LearnChrome";
import { Section, Stat, StatRow, Insight, C } from "@/components/ui/kit";
import { Tag, api } from "@/components/arena/ui";
import { AI_SCENES } from "@/lib/session-extra";
import { SMARTEDU_URL } from "@/lib/resources";
import { MODEL } from "@/lib/model";

type Stats = { tutor: number; personas: number; arenaTurns: number; judge: number; peer: number; pdca: number; certify: number; reject: number; declares: number; noAi: number; reviews: number };

const AGENTS = [
  { icon: "🤖", name: "小创 · 学习助手", kind: "个人智能体", where: "22 次课的课前预习、上机课 P 计划环节", how: "学生提问、让它检查提纲或把计划写清楚；回答优先引用课程知识库与本人项目里已认证的内容", can: "讲解、追问、检查是否诱导或缺证据", cannot: "不替学生写作业、不打分；起草的内容必须学生核对认证后才算数", stat: "tutor", unit: "次调用" },
  { icon: "👥", name: "数字用户群", kind: "群体智能体", where: "第 8 次课生成，第 18、20 次课交锋", how: "由学生上传的真实访谈（已脱敏）生成，每位数字用户的回答都带原话出处", can: "按画像试用、质疑，帮助暴露假设漏洞", cannot: "不说访谈里没有的话；不能替代现实验证，现实验证须教师确认", stat: "arenaTurns", unit: "次交锋" },
  { icon: "⚖️", name: "AI 评委团（5 角色）", kind: "群体智能体", where: "上机课 D 执行环节（第 11、18、20 次课）", how: "投资人、比赛评委、产业导师、用户代表、政策专家各提一问，重点追问“证据从哪来”", can: "对抗质询，促使学生用证据回应", cannot: "只提问、不评价、不打分；无模型时自动改用题库，课堂断网也能上", stat: "judge", unit: "次质询" },
  { icon: "🧭", name: "学习诊断", kind: "规则引擎（非生成式）", where: "每次课结束后、成长档案首页", how: "按本人的前后测、课堂小测、PDCA 结论、作品与学情问卷，按固定规则给出 1–6 条建议", can: "指出该练哪一次课、该补什么证据", cannot: "不调用模型、不与他人比较、不打分", stat: "declares", unit: "份 AI 使用申报" },
  { icon: "🧩", name: "项目本体 · auto Ontology", kind: "生成式 + 人工认证", where: "第 5、7、8、11、18、20 次课", how: "AI 从访谈与资料中自动抽取赛道、问题、证据、决策等对象并建立关系，学生逐条核对后认证，形成项目本体图", can: "把零散资料组织成可追溯的证据链", cannot: "未经学生认证的对象只是草稿，不计入进度；原话在资料中找不到会被标出", stat: "certify", unit: "次认证" },
  { icon: "🩺", name: "作品综合体检", kind: "规则计算（非生成式）", where: "第 20 次课 FDE 交付评审、我的团队", how: "按本体完整度、证据强度、用户试用评价、迭代速度、部署与交付、采纳改进 6 个维度，由记录计算完成度指数，并给出风险提示", can: "为分组诊断和导师点评提供共同依据", cannot: "不是成绩、不调用模型、不排名", stat: "assist", unit: "份小创草稿" },
  { icon: "📺", name: "课堂大屏 · 学情分析", kind: "数据驱动", where: "教师上课投屏（星环开场、课堂大屏）", how: "实时汇总导入选择、前后测、各队 PDCA 步骤、同伴提问与质询数", can: "帮助教师当堂调整讲解、点名干预", cannot: "大屏只显示席位号与项目名，不显示学生姓名", stat: "pdca", unit: "轮 PDCA" },
];

const SCENE_MAP: Record<(typeof AI_SCENES)[number], string> = {
  "学情数据采集与分析": "第 1 次课学情问卷 + 证据意识前测；课堂大屏实时汇总导入选择与前后测",
  "数字资源整合与运用": "真实访谈 → 数字用户群（带原话出处）；课程知识库、案例 / 政策 / 模板资源嵌入各次课",
  "适配的教学场景设计": "理论课 BOPPPS、上机课 PDCA 两套模板；3D 创业OPC园区按生命线 9 阶段组织 22 次课",
  "多维智能评价反馈": "过程性 / 增值性 / 终结性三类评价全部由记录计算；6 维作品体检；自评、同伴、教师、产业导师、平台五方评价汇总",
  "师生机协同教学": "学生提出与判断 + 数字用户群与评委团质询 + 教师大屏干预与确认（人判断、AI 执行）",
  "个性化学习支持": "按本人数据生成的学习建议；小创个别答疑；成长档案中的下一步提示",
};

export default function AgentsPage() {
  const [s, setS] = useState<Stats | null>(null);
  useEffect(() => { api<Stats>("/api/agents/stats").then(setS).catch(() => null); }, []);
  const v = (k: string) => (s ? (s as Record<string, number>)[k] : "—");

  return (
    <LearnChrome title="智能体与数据治理说明" subtitle="平台里的每个智能体在哪用、能做什么、不能做什么；数据怎么管、AI 怎么用才算诚信">
      <div style={{ display: "grid", gap: 14 }}>
        <StatRow>
          <Stat label="小创调用" value={v("tutor")} unit="次" />
          <Stat label="数字用户交锋" value={v("arenaTurns")} unit="次" color={C.accent} />
          <Stat label="评委团质询" value={v("judge")} unit="次" color={C.warn} />
          <Stat label="学生核对认证 AI 草稿" value={v("certify")} unit="次" note={s ? `驳回 ${s.reject} 次` : ""} color={C.ok} />
          <Stat label="AI 使用申报" value={v("declares")} unit="份" note={s ? `其中未使用 AI ${s.noAi} 份` : ""} color={C.orange} />
        </StatRow>

        <Section title="平台里的教学智能体">
          <Insight>教学模式：{MODEL.name}。坚持“人判断、AI 执行”：智能体负责讲解、追问、质询、抽取本体与汇总分析，所有结论由学生依据证据判断、由教师与产业导师确认。</Insight>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 12 }}>
            {AGENTS.map((a) => (
              <div key={a.name} style={{ borderRadius: 12, padding: 14, border: "1px solid var(--line)", background: "var(--card2)" }}>
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><span style={{ fontSize: 24 }}>{a.icon}</span><b style={{ fontSize: 17 }}>{a.name}</b><Tag color={C.accent}>{a.kind}</Tag></div>
                <div style={{ fontSize: 14.5, lineHeight: 1.75, marginTop: 6 }}>
                  <div><b>在哪用：</b>{a.where}</div>
                  <div><b>怎么用：</b>{a.how}</div>
                  <div style={{ color: "color-mix(in srgb, #15803D, #fff var(--lift, 0%))" }}><b>能做：</b>{a.can}</div>
                  <div style={{ color: "color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))" }}><b>不能做：</b>{a.cannot}</div>
                  <div style={{ color: "var(--mut)" }}>实时：{v(a.stat)} {a.unit}</div>
                </div>
              </div>
            ))}
          </div>
        </Section>

        <Section title="人工智能赋能的 6 类教学情境（赛道要求至少体现 2 类）">
          <div style={{ display: "grid", gap: 6 }}>
            {AI_SCENES.map((k) => (
              <div key={k} style={{ display: "grid", gridTemplateColumns: "minmax(140px,190px) 1fr", gap: 10, padding: "8px 10px", borderRadius: 8, background: "var(--card2)", fontSize: 15 }}>
                <b>{k}</b><span>{SCENE_MAP[k]}</span>
              </div>
            ))}
          </div>
        </Section>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 14 }}>
          <Section title="数据治理">
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 15, lineHeight: 1.9 }}>
              <li>最小化采集：只记录学习行为、作答与作品链接，不采集与教学无关的信息。</li>
              <li>匿名展示：学生端、课堂大屏、星环只显示席位号、项目名与虚拟头像；真实姓名只在管理后台出现。</li>
              <li>访谈脱敏：上传访谈前删除姓名、电话、单位等可识别信息。</li>
              <li>作品只存链接与截图，不托管学生作品；数据存放在学校部署的服务器上，不新增第三方云服务。</li>
              <li>模型调用走部署时配置的接口；学生可绑定自己的密钥，平台不保存对话以外的个人数据。</li>
            </ul>
          </Section>
          <Section title="学术诚信">
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 15, lineHeight: 1.9 }}>
              <li>AI 起草的内容一律是“草稿”，学生逐条核对、认证后才计入项目；可以驳回。</li>
              <li>每次课结束填写 AI 使用申报：用 AI 做了什么、哪些判断是自己做的。</li>
              <li>证据要有出处，AI 引用的用户原话在资料里查不到会被标出。</li>
              <li>计分只认证据；评委团只提问不打分；成绩由教师判断。</li>
            </ul>
          </Section>
          <Section title="安全合规">
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 15, lineHeight: 1.9 }}>
              <li>遵守个人信息保护与数据安全相关法律法规；学生作品须标识 AI 生成内容（第 15 次课专门训练）。</li>
              <li>现实验证、作品部署、参赛获奖由教师确认，教师随时可以插入干预卡（人在环中）。</li>
              <li>不支持 3D 或断网时自动降级：平面视图、题库质询，课堂照常进行。</li>
            </ul>
            {SMARTEDU_URL && <div style={{ marginTop: 10 }}><a href={SMARTEDU_URL} target="_blank" rel="noopener noreferrer" style={{ color: "#22D3EE", fontWeight: 700 }}>国家高等教育智慧教育平台 · 本课程资源 ↗</a></div>}
            <div style={{ marginTop: 8, fontSize: 14, color: "var(--mut)" }}>更多说明见 <Link href="/compliance" style={{ color: "#22D3EE" }}>合规与隐私说明</Link></div>
          </Section>
        </div>
      </div>
    </LearnChrome>
  );
}
