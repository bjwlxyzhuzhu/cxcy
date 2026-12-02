"use client";
// 学生操作指南（屏幕上是 HUD 风格，打印 / 另存 PDF 时自动变白底黑字）。
// 对标第 8 赛道“构建基于人工智能技术的学习环境……为学生提供详细的操作指南”。
// 内容只描述平台里真实存在的操作入口；不写初始密码等敏感信息。
import Link from "next/link";
import LearnChrome from "../learn/LearnChrome";
import { Section, Insight, C } from "@/components/ui/kit";
import { Tag } from "@/components/arena/ui";
import { SESSIONS, STAGES } from "@/lib/curriculum";

type Step = { t: string; d: React.ReactNode };
const NAV = [
  ["start", "1 第一次登录"], ["map", "2 认识平台"], ["class", "3 每次课怎么上"], ["lab", "4 上机课 PDCA 闯关"], ["team", "5 组队与项目"],
  ["works", "6 提交作品"], ["tests", "7 问卷与测验"], ["ai", "8 AI 使用规范"], ["fde", "FDE 项目与本体验证"], ["open", "9 公开课当天"], ["plaza", "作品广场"], ["award", "10 参赛获奖登记"], ["faq", "11 常见问题"],
];

function Steps({ items }: { items: Step[] }) {
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
      {items.map((s, i) => (
        <li key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <span style={{ flex: "none", width: 28, height: 28, borderRadius: 14, display: "grid", placeItems: "center", fontWeight: 800, fontSize: 14, background: "#0891B2", color: "#fff" }}>{i + 1}</span>
          <div style={{ fontSize: 15.5, lineHeight: 1.75 }}><b>{s.t}</b>{s.d ? <>：{s.d}</> : null}</div>
        </li>
      ))}
    </ol>
  );
}
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 15.5, lineHeight: 1.8, margin: "0 0 8px" }}>{children}</p>;
const K = ({ children }: { children: React.ReactNode }) => <b style={{ color: "color-mix(in srgb, #0891B2, #fff var(--lift, 0%))" }}>{children}</b>;

export default function GuidePage() {
  const labs = SESSIONS.filter((s) => s.type === "lab").map((s) => s.no).join("、");
  return (
    <LearnChrome title="学生操作指南" subtitle="《创新创业基础》44 课时 · 22 次课 · 从第一次登录到参赛获奖，按这份指南一步步来">
      <div style={{ display: "grid", gap: 14, maxWidth: 1000 }} className="guide">
        <Section>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <b style={{ fontSize: 16 }}>目录</b>
            {NAV.map(([id, l]) => <a key={id} href={`#${id}`} style={{ fontSize: 14.5, color: "#0E7490", textDecoration: "none", border: "1px solid var(--line)", borderRadius: 999, padding: "3px 10px" }} className="no-print">{l}</a>)}
            <button onClick={() => window.print()} className="no-print" style={{ marginLeft: "auto", fontSize: 14.5, fontWeight: 700, background: C.primary, color: "#fff", border: "none", borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontFamily: "inherit" }}>🖨 打印 / 另存 PDF</button>
          </div>
          <Insight color={C.accent}>一句话记住：每次课都走“课前 → 课中 → 课后”三段；所有结论都要有证据；AI 能帮你讲解、追问、质询，但判断由你自己做。</Insight>
        </Section>

        <Section title={<span id="start">1 第一次登录</span>}>
          <Steps items={[
            { t: "打开平台", d: "用老师给的网址打开，选“学生”标签。" },
            { t: "账号与密码", d: <>账号是你的<K>学号</K>，初始密码由老师告诉你。</> },
            { t: "立即改密码", d: <>登录后点右上角的头像（显示积分的地方）→ 账户中心 → <K>修改密码</K>（不少于 6 位）。</> },
            { t: "进入园区", d: "登录后自动进入“创业OPC园区”，第一次会看到任务简报，点“进入园区 ▶”。" },
          ]} />
        </Section>

        <Section title={<span id="map">2 认识平台：左侧 4 个入口</span>}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,220px),1fr))", gap: 10 }}>
            {[
              ["🏙 创业OPC园区", "首页。9 栋楼 = 作品生命线 9 个阶段，点楼看这一阶段的课；底部时间轴是 9 个阶段。"],
              ["📘 我的课程", "22 次课按阶段排好，点“进入本次课”。"],
              ["🏅 我的成长档案", "生命线进度、作品库、参赛获奖、学习建议。跨学期一直保留。"],
              ["👥 我的团队", "团队项目：新建项目、添加队友、项目 8 步进度。"],
            ].map(([t, d]) => <div key={t} style={{ padding: 12, borderRadius: 10, background: "var(--card2)", border: "1px solid var(--line)" }}><b style={{ fontSize: 16 }}>{t}</b><div style={{ fontSize: 14.5, lineHeight: 1.7, marginTop: 4 }}>{d}</div></div>)}
          </div>
          <P>9 个阶段：{STAGES.map((s) => `${s.no} ${s.label}`).join(" → ")}。页面底部“智能体与数据治理说明”介绍了平台里的每个智能体能做什么、不能做什么。</P>
        </Section>

        <Section title={<span id="class">3 每次课怎么上（22 次课都一样）</span>}>
          <P>打开“我的课程”→ 找到本次课 →“进入本次课”。页面从上到下依次是：</P>
          <div style={{ display: "grid", gap: 8 }}>
            {[
              ["前", "课前", "看课前任务，课前做完；在“我的课前完成情况”写一两句（做了什么、遇到什么问题）。第 1 次课在这里填学情问卷。"],
              ["B", "导入", "看一个真实情境，点选你的答案（可以改）。全班的选择会实时显示在老师的大屏上。"],
              ["O", "本次目标", "读 3 个目标，带着它们往下学。"],
              ["P", "前测", "有前测的课先做前测，提交后不能改；只用来看你自己的变化，不计入课程成绩。"],
              ["P", "参与", "理论课：完成课堂任务（短填）。上机课：PDCA 闯关（见第 4 节）。"],
              ["AI", "小创 · 本课助手", "需要时让小创生成本课材料的草稿（如访谈提纲）、帮你写清楚、挑毛病或讲概念。每份草稿都要你选“核对后采用”（写改了什么）或“不采用”（写为什么），这条判断会留在你的档案里。"],
              ["P", "后测", "同样的题再做一次，页面会显示“前测 → 后测”。"],
              ["S", "总结", "读“今天的核心观点”和“今天的思考”，写一句话反思，并完成 AI 使用申报。"],
              ["后", "课后", "看课后任务，做完后写“我的课后完成情况”；下面有平台按你的记录给出的“下一步建议”。"],
            ].map(([n, t, d]) => (
              <div key={t} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "8px 10px", borderRadius: 8, background: "var(--card2)" }}>
                <span style={{ flex: "none", width: 30, height: 30, borderRadius: 6, background: "#0891B2", color: "#fff", display: "grid", placeItems: "center", fontWeight: 800 }}>{n}</span>
                <div style={{ fontSize: 15, lineHeight: 1.7 }}><b>{t}</b>　{d}</div>
              </div>
            ))}
          </div>
          <P>一次课算“完成”：提交了总结反思。园区底部时间轴和老师那边都按这个统计，所以<K>每次课都要交反思</K>。</P>
        </Section>

        <Section title={<span id="lab">4 上机课：PDCA 闯关（第 {labs} 次课）</span>}>
          <P>团队共用同一轮记录，队友推进后页面每 15 秒自动同步。必须按顺序走，一轮走完会锁定，下一轮另开，旧版本保留。</P>
          <Steps items={[
            { t: "P 计划（研）", d: "写这一轮要做 / 要验证的东西，可以点选下方的提示词再补充。" },
            { t: "D 执行（演）", d: "动手做：搭智能体、整理访谈、与数字用户群交锋。有评委团的课，点“请评委团质询”，投资人、比赛评委、产业导师、用户代表、政策专家会各提一个问题。把讨论结论写下来。" },
            { t: "C 检查（评）", d: <>选“达成 / 证实”“未达成 / 证伪”或“证据不足”，并<K>写出依据</K>（用户原话、使用数据、测试结果）。没有证据就选“证据不足”，这不扣分。</> },
            { t: "A 处理（改）", d: "写下修正了什么；需要交作品的到成长档案提交新版本。" },
          ]} />
          <P>建议队内轮换角色（研究员、开发、验证、路演），每一轮由不同的人提交，这样每个人的成长档案里都有自己的记录。</P>
        </Section>

        <Section title={<span id="team">5 组队与项目（第 5 次课）</span>}>
          <Steps items={[
            { t: "组队", d: "每队 3–5 人，推荐 4 人；选一位队长。" },
            { t: "队长新建项目", d: <>左侧“我的团队”→ 在“新建项目”里写项目名 →“新建”。</> },
            { t: "队长添加队友", d: <>同一页面上方“添加队友（填学号）”→ 输入队友学号 →“添加”。只有队长和老师能添加。</> },
            { t: "队友确认", d: "队友刷新“我的团队”，在“当前项目”里能看到这个项目即可。" },
            { t: "填写 FDE 项目任务书", d: <>“我的团队”→ FDE 真实项目 → 项目任务书：需求方（写单位类型，不写真实单位名）、业务场景、要解决的问题、<K>验收标准</K>（一行一条，尽量可量化），可上传需求方证明。交付评审前点“标记已交付”。</> },
            { t: "看项目本体图与体检", d: "同一面板里的“项目本体图”显示你们认证过的对象和它们的关系；“作品体检”按 6 个维度给出完成度指数和风险提示（不是成绩）。" },
          ]} />
        </Section>

        <Section title={<span id="works">6 提交作品（第 13、14、16、20 次课）</span>}>
          <Steps items={[
            { t: "打开作品库", d: "“我的成长档案”→ 智能体作品库 →“提交作品 / 新版本”。" },
            { t: "填写", d: "作品名称、版本号（V0.1、V0.2……V1.0）、所处阶段、作品链接、这个版本改了什么、依据是什么，可附一张截图。" },
            { t: "已部署要能打开", d: <>阶段选“已部署 / 应用中”时必须填别人能打开的链接，老师<K>打开确认后</K>才点亮“部署”阶段。</> },
            { t: "只增不改", d: "每次更新都提交新版本，旧版本保留，形成迭代链。被退回的版本会写明原因，改好后重新提交。" },
          ]} />
          <P>平台记不到的真实进展（如在企业、景区试用两周、真实用户 12 人），在档案的“阶段记录”里写一条，老师确认后计入。</P>
        </Section>

        <Section title={<span id="plaza">作品广场：试用、点评、得贡献值</span>}>
          <Steps items={[
            { t: "试用", d: "左侧“作品广场”→ 选一个同学的作品 →“打开试用”，真的用一用。" },
            { t: "点评", d: <>点“试用后点评”：勾选“我亲手试用过”、给有用程度打星、选问题类型、写问题或建议（不少于 8 个字）——这样才是<K>有效点评</K>，你 +2 贡献值，写了“最打动我的一点”再 +1（每天最多 12）。</> },
            { t: "被点评", d: "你的团队作品每收到一条有效点评，团队每人 +1（每个作品最多 30）。" },
            { t: "采纳", d: "在“我的作品收到的点评”里，对有用的点评写回应（改了什么、依据）并“有用并采纳”：点评者 +3，你 +2。" },
          ]} />
          <P>贡献值是课堂互动激励，不计入课程成绩；不能点评自己团队的作品；老师可隐藏不当点评，相关贡献值随之扣除。</P>
        </Section>

        <Section title={<span id="tests">7 问卷与测验</span>}>
          <div style={{ display: "grid", gap: 6, fontSize: 15, lineHeight: 1.75 }}>
            <div><Tag color={C.accent}>第 1 次课</Tag> 学情问卷 8 题（不计分，帮老师了解全班起点）+ 证据意识前测 6 题。</div>
            <div><Tag color={C.accent}>部分课次</Tag> 课堂小测：课上先做前测、课末做后测，看本次课的变化。</div>
            <div><Tag color={C.accent}>第 22 次课</Tag> 证据意识后测，和第 1 次课对比。</div>
            <div style={{ color: "var(--mut)" }}>测验提交后不能修改；只用来看自己的变化，不计入课程成绩。请第 1 次和第 22 次课都完成，否则前后无法对比。</div>
          </div>
        </Section>

        <Section title={<span id="ai">8 AI 使用规范（学术诚信）</span>}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,300px),1fr))", gap: 10 }}>
            <div style={{ padding: 12, borderRadius: 10, background: "color-mix(in srgb, #15803D 16%, transparent)" }}>
              <b>可以</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 20, fontSize: 15, lineHeight: 1.8 }}>
                <li>请小创讲解概念、检查访谈提纲、把计划写清楚</li>
                <li>让数字用户群和评委团质疑你的方案</li>
                <li>用 AI 帮忙起草，再由你逐条核对、修改</li>
              </ul>
            </div>
            <div style={{ padding: 12, borderRadius: 10, background: "color-mix(in srgb, #B91C1C 16%, transparent)" }}>
              <b>不可以</b>
              <ul style={{ margin: "6px 0 0", paddingLeft: 20, fontSize: 15, lineHeight: 1.8 }}>
                <li>把 AI 起草的内容不经核对直接认证</li>
                <li>编造用户原话、数据或出处（找不到来源的不用）</li>
                <li>上传含他人姓名、电话、单位的访谈记录（先脱敏）</li>
              </ul>
            </div>
          </div>
          <P>每次课的“总结”里都有 <K>AI 使用申报</K>：勾选这次用 AI 做了什么，写一句哪些判断是你自己做的、核对了什么；没用就选“没有使用 AI”。</P>
        </Section>

        <Section title={<span id="fde">FDE 项目、本体验证与“今天的思考”</span>}>
          <Steps items={[
            { t: "领取项目（第 5 次课）", d: "队长打开“项目工作台”，在“FDE 真实项目库”里点“查看并领取”，选 1 个项目。平台会建好项目，并预填任务书里的需求方和场景。需求一栏是要你们去问清楚的问题，不是现成答案。" },
            { t: "填任务书", d: "在“我的团队 → FDE 真实项目”里把需求、验收标准写清楚，并上传需求方确认的证明（聊天截图、会议记录等）。" },
            { t: "本体验证", d: "在“本体验证”里输入一个需求方真的会问的问题。平台会列出问题里的关键词，告诉你哪些在本体里找得到、哪些找不到。找不到的就是缺口：去补访谈、测试数据，再认证。至少命中 1 个已认证对象，才算“答得上”。" },
            { t: "今天的思考", d: "每次课的课次页上有一张“今天的思考”卡片，是一个和项目有关的决策情境。写下你会怎么做、为什么，答案会留在你的成长档案里。" },
          ]} />
          <P>本体验证只做提示，不打分；最后由团队和老师判断。</P>
        </Section>

        <Section title={<span id="open">9 公开课当天（第 20 次课 · FDE 交付评审会）</span>}>
          <Steps items={[
            { t: "课前", d: "各队核对 FDE 任务书的验收标准、整理好本体图与证据；演示队准备 3 分钟交付演示（客户、本体图、交付物、证据）。" },
            { t: "开场与前测", d: "做导入选择题和 3 道前测。" },
            { t: "看演示、亲手试用", d: "在本次课页面的“给同伴作品挑一个问题”里选正在演示的作品，点“打开……试用”在自己的设备上用一用，勾选“我亲手试用过”。" },
            { t: "挑问题、写亮点", d: "选问题类型，写下你的问题和“最打动我的一点”。问题会匿名汇总给对方，也会实时出现在老师的作品展台大屏上。" },
            { t: "分组诊断", d: "看大屏上的作品体检和同伴点评，请评委团质询，小组讨论选出最关键的 1 个问题，交给老师转给产业导师。" },
            { t: "听产业导师点评", d: "导师通过腾讯会议远程点评，并在平台留下意见（屏幕上只显示“产业导师”）。" },
            { t: "用证据回应、提交改进", d: "完成 C 检查与 A 处理，到成长档案提交 V1.0。" },
            { t: "后测与反思", d: "做 3 道后测，写一句反思，完成 AI 使用申报。" },
          ]} />
          <P>平时怎么上就怎么上，不需要背台词。录课镜头记录的是你们真实的讨论和质询。</P>
        </Section>

        <Section title={<span id="award">10 参赛获奖登记（课程结束后也可以）</span>}>
          <Steps items={[
            { t: "登记", d: "“我的成长档案”→ 参赛与获奖 →“登记参赛 / 获奖”，填赛事名称、级别、等次、日期。" },
            { t: "佐证", d: "获奖必须附证书图片或公示链接。" },
            { t: "审核", d: "老师审核通过后进入园区中央的荣誉馆。获奖只进档案，不计入课程成绩。" },
          ]} />
        </Section>

        <Section title={<span id="faq">11 常见问题</span>}>
          <div style={{ display: "grid", gap: 8, fontSize: 15, lineHeight: 1.75 }}>
            {[
              ["忘记密码", "找任课老师在后台“账号管理”里重置。"],
              ["园区很卡或打不开 3D", "点园区右上角的“平面”切换为平面视图，内容和功能完全一样。"],
              ["提示“积分不足”", "AI 对话会扣积分。找老师补充，或在账户中心绑定自己的 API Key（用自己的额度）。"],
              ["我还没有项目", "第 5 次课组队后由队长新建并添加你；在此之前的课次不需要项目。"],
              ["评委团提示“使用题库质询”", "说明当时没有可用的模型，题目来自内置题库，照常回应即可。"],
              ["测验交错了", "测验提交后不能修改，下一次测验认真作答即可；测验不计入课程成绩。"],
            ].map(([q, a]) => <div key={q} style={{ padding: "8px 12px", borderRadius: 8, background: "var(--card2)" }}><b>{q}</b>　{a}</div>)}
          </div>
          <P>还有问题：页面底部 <Link href="/agents" style={{ color: "#22D3EE" }}>智能体与数据治理说明</Link>，或直接问任课老师。</P>
        </Section>
      </div>
      <style>{`.guide section{scroll-margin-top:90px} @media print{ .no-print{display:none!important} .guide section{break-inside:avoid} }`}</style>
    </LearnChrome>
  );
}
