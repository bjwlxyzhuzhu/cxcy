"use client";
// 学生操作指南（屏幕上是深色毛玻璃，打印 / 另存 PDF 时自动变白底黑字、全部展开）。
// 对标第 8 赛道“构建基于人工智能技术的学习环境……为学生提供详细的操作指南”。
// 内容只描述平台里真实存在的操作入口；不写初始密码等敏感信息。
import Link from "next/link";
import LearnChrome from "../learn/LearnChrome";
import { SESSIONS } from "@/lib/curriculum";
type Step = { t: string; d: React.ReactNode };

function Steps({ items }: { items: Step[] }) {
  return (
    <ol className="gd-steps">
      {items.map((s, i) => (
        <li key={i}><span>{i + 1}</span><div><b>{s.t}</b>{s.d ? <>：{s.d}</> : null}</div></li>
      ))}
    </ol>
  );
}

const K = ({ children }: { children: React.ReactNode }) => <b className="gd-k">{children}</b>;

/** 一节内容：默认折叠，标题行就是这一节的一句话结论 */
function Topic({ id, no, title, gist, children, open }: { id: string; no: string; title: string; gist: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details id={id} className="glass gd-topic" open={open}>
      <summary><b className="gd-no">{no}</b><span className="gd-tt">{title}</span><span className="gd-gist">{gist}</span></summary>
      <div className="gd-body">{children}</div>
    </details>
  );
}
// 学生每天会用到的 5 个入口，按使用顺序画成一条线
const FLOW = [
  ["今天", "打开就知道下一步做什么"],
  ["我的项目", "小组项目 8 步产品线"],
  ["课程", "22 次课，课前 · 课中 · 课后"],
  ["作品广场", "试用同学作品，用证据提问"],
  ["成长档案", "作品、获奖、阶段记录"],
];

const CLASS_FLOW = [["课前", "前置任务"], ["B", "导入"], ["O", "目标"], ["P", "前测"], ["P", "参与"], ["P", "后测"], ["S", "总结反思"], ["课后", "下一步建议"]];
const PDCA = [["P", "计划", "这一轮要验证什么"], ["D", "执行", "搭、访谈、请评委质询"], ["C", "检查", "达成 / 证伪 / 证据不足 + 依据"], ["A", "处理", "写改了什么，提交新版本"]];

export default function GuidePage() {
  const labs = SESSIONS.filter((s) => s.type === "lab").map((s) => s.no).join("、");
  const printAll = () => { document.querySelectorAll<HTMLDetailsElement>(".gd-topic").forEach((d) => { d.open = true; }); setTimeout(() => window.print(), 60); };
  return (
    <LearnChrome title="操作指南" subtitle="一张图看懂平台；下面每一节点开看细节">
      <div className="guide">
        {/* 一张图：5 个入口 */}
        <section className="glass gd-hero">
          <div className="gd-flow">
            {FLOW.map(([t, d], i) => (
              <div key={t} className="gd-node">
                <b>{String(i + 1).padStart(2, "0")}</b><span className="gd-nt">{t}</span><span className="gd-nd">{d}</span>
              </div>
            ))}
          </div>
          <div className="gd-rule"><span>记住一句话</span>每次课走“课前 → 课中 → 课后”；所有结论都要有证据；AI 帮你讲解、追问、质询，判断由你自己做。</div>
          <button onClick={printAll} className="gd-print no-print">打印 / 另存 PDF</button>
        </section>
        <Topic id="start" no="01" title="第一次登录" gist="学号登录 → 立即改密码 → 进入“今天”" open>
          <Steps items={[
            { t: "打开平台", d: "用老师给的网址打开，选“学生”标签。" },
            { t: "账号与密码", d: <>账号是你的<K>学号</K>，初始密码由老师告诉你。</> },
            { t: "立即改密码", d: <>点右上角的头像（显示积分的地方）→ 账户中心 → <K>修改密码</K>（不少于 6 位）。</> },
            { t: "进入“今天”", d: "登录后先到“今天”：最上面一块就是你下一步要做的事。" },
          ]} />
        </Topic>
        <Topic id="map" no="02" title="认识平台" gist="左侧 5 个入口；鼠标移上去侧栏展开">
          <Steps items={[
            { t: "今天", d: "下一步、这节课的时间线、两条待办。" },
            { t: "我的项目", d: "小组项目的 8 步产品线，每一步写清楚 AI 做什么、你做什么、怎样算完成。" },
            { t: "课程", d: "22 次课按 9 个阶段排好，已交反思的课打 ✓。" },
            { t: "作品广场", d: "试用同学的作品、点评、得贡献值。" },
            { t: "成长档案", d: "生命线进度、作品库、参赛获奖、阶段记录，跨学期一直保留。" },
            { t: "更多", d: "侧栏下方：3D 创业园区、本指南。" },
          ]} />
        </Topic>
        <Topic id="class" no="03" title="每次课怎么上" gist="22 次课同一个节奏；交了反思才算完成">
          <div className="gd-chain" aria-label="一次课的顺序">
            {CLASS_FLOW.map(([n, t], i) => <div key={i}><b>{n}</b><span>{t}</span></div>)}
          </div>
          <Steps items={[
            { t: "进入", d: "“课程”→ 本次课 → 进入这节课；顶部分“课前 / 课中 / 课后”三段。" },
            { t: "导入与前测", d: "点选导入题的答案（全班选择会显示在老师大屏）；有前测的课先做前测，提交后不能改，不计入成绩。" },
            { t: "课堂任务", d: "理论课做短填；上机课做 PDCA 闯关（下一节）。" },
            { t: "小创 · 本课助手", d: <>可以让小创起草本课材料，但每份草稿都要你选<K>核对后采用</K>（写改了什么）或“不采用”（写为什么）。</> },
            { t: "后测与总结", d: <>再做一次同样的题，看“前测 → 后测”；写一句反思并完成 AI 使用申报。<K>每次课都要交反思</K>。</> },
          ]} />
        </Topic>
        <Topic id="lab" no="04" title="上机课：PDCA 闯关" gist={`第 ${labs} 次课；全组共用一轮，按顺序走`}>
          <div className="gd-pdca">
            {PDCA.map(([k, t, d]) => <div key={k}><b>{k}</b><span className="gd-nt">{t}</span><span className="gd-nd">{d}</span></div>)}
          </div>
          <Steps items={[
            { t: "同步", d: "队友推进后页面每 15 秒自动同步；一轮走完会锁定，下一轮另开，旧版本保留。" },
            { t: "检查要有依据", d: <>C 检查必须<K>写出依据</K>（用户原话、使用数据、测试结果）；没有证据就选“证据不足”，不扣分。</> },
            { t: "轮换角色", d: "每一轮由不同的人提交，这样每个人的成长档案里都有自己的记录。" },
          ]} />
        </Topic>
        <Topic id="team" no="05" title="组队与项目" gist="全班 8 组 × 6 人；组长定题目、写情景、选组号、挑组员；组员自己填分工">
          <div className="gd-team">
            <svg viewBox="0 0 200 170" aria-hidden>
              <line x1="100" y1="22" x2="30" y2="142" /><line x1="30" y1="142" x2="170" y2="142" /><line x1="170" y1="142" x2="100" y2="22" />
              {[[48, 60], [82, 30], [118, 30], [152, 60], [70, 162], [130, 162]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="10" className={i === 1 ? "lead" : ""} />)}
            </svg>
            <div>三张双人长条桌拼成三角形，一组 6 人；黄色是组长（团队负责人）。</div>
          </div>
          <Steps items={[
            { t: "当组长", d: <>“我的项目”→ 管理小组 → 写本组题目和<K>项目情景</K>（谁、在什么场景、遇到什么问题），在 1–8 里选一个没人用的<K>组号</K> →“成为第 N 组组长”。没想好题目，可以点宝鸡本地产业、文旅、农业、社会服务、教育的推荐题目。</> },
            { t: "挑组员", d: "同一面板里列出本班还没分组的同学学号（只显示学号），勾选后“加入本组”；也可以直接填学号。最多 6 人。" },
            { t: "组员填分工", d: <>被加入后在“我的项目 → 我的小组”填自己的<K>分工</K>（如用户访谈、原型设计、路演答辩）。填好后组内显示“张*”这样的姓氏，不再显示学号；分工用来区分每个人的贡献，不计分。</> },
            { t: "改题目 / 情景 / 组号", d: "组长随时可以在“题目、情景与组号”里修改；组号在本班不能重复。课堂“本体拼图”直接用本组情景当情景卡。" },
            { t: "老师大屏", d: "课堂大屏的“8 组分组图”按“第 N 组 · 项目名”显示每组的座位、在线和 8 步进度。" },
          ]} />
        </Topic>
        <Topic id="fde" no="06" title="FDE 真实项目与本体验证" gist="第 5 次课由组长领取；需求要你们去问清楚">
          <Steps items={[
            { t: "领取", d: "还没有项目时，“我的项目”里会出现“FDE 真实项目库”，组长选 1 个领取；平台会预填任务书里的需求方和场景。" },
            { t: "任务书", d: <>把需求、<K>验收标准</K>（一行一条，尽量可量化）写清楚，上传需求方确认的证明（聊天截图、会议记录等）。</> },
            { t: "本体验证", d: "输入一个需求方真的会问的问题，平台告诉你哪些关键词在本体里找得到、哪些找不到；找不到的就是要补的证据。只做提示，不打分。" },
            { t: "今天的思考", d: "每次课页面上有一张决策情境卡，写下你会怎么做、为什么，留在成长档案里。" },
          ]} />
        </Topic>
        <Topic id="works" no="07" title="提交作品" gist="第 13、14、16、20 次课；只增不改，形成迭代链">
          <Steps items={[
            { t: "打开作品库", d: "“成长档案”→ 作品库 →“提交作品 / 新版本”。" },
            { t: "填写", d: "名称、版本号（V0.1 … V1.0）、阶段、链接、这一版改了什么、依据是什么，可附截图。" },
            { t: "已部署要能打开", d: <>选“已部署 / 应用中”必须填别人能打开的链接，老师<K>打开确认后</K>才点亮“部署”阶段。</> },
            { t: "平台记不到的进展", d: "如在企业试用两周、真实用户 12 人，在“阶段记录”写一条，老师确认后计入。" },
          ]} />
        </Topic>
        <Topic id="plaza" no="08" title="作品广场" gist="试用 → 有效点评 → 采纳回应，三步都有贡献值">
          <Steps items={[
            { t: "试用", d: "选一个同学的作品 →“打开试用”，真的用一用。" },
            { t: "有效点评", d: <>勾“我亲手试用过”、打星、选问题类型、问题不少于 8 个字才算<K>有效点评</K>。具体加分规则写在作品广场顶部。</> },
            { t: "采纳", d: "对有用的点评写回应（改了什么、依据）并“有用并采纳”。" },
            { t: "说明", d: "贡献值是课堂互动激励，不计入课程成绩；不能点评自己组的作品。" },
          ]} />
        </Topic>
        <Topic id="tests" no="09" title="问卷与测验" gist="第 1 次与第 22 次课都要做，才能前后对比">
          <Steps items={[
            { t: "第 1 次课", d: "学情问卷 8 题（不计分）+ 证据意识前测 6 题。" },
            { t: "部分课次", d: "课上前测、课末后测，看本次课的变化。" },
            { t: "第 22 次课", d: "证据意识后测，和第 1 次课对比。测验提交后不能修改，不计入课程成绩。" },
          ]} />
        </Topic>
        <Topic id="ai" no="10" title="AI 使用规范" gist="AI 起草，你核对；不编造、不上传个人信息">
          <div className="gd-do">
            <div className="ok"><b>可以</b><ul><li>请小创讲解概念、检查访谈提纲</li><li>让数字用户群和评委团质疑你的方案</li><li>AI 起草，你逐条核对、修改</li></ul></div>
            <div className="no"><b>不可以</b><ul><li>AI 草稿不经核对直接认证</li><li>编造用户原话、数据或出处</li><li>上传含他人姓名、电话、单位的记录（先脱敏）</li></ul></div>
          </div>
          <p className="gd-p">每次课的“总结”里都有 <K>AI 使用申报</K>：勾选这次用 AI 做了什么、哪些判断是你自己做的；没用就选“没有使用 AI”。</p>
        </Topic>
        <Topic id="open" no="11" title="公开课当天（第 20 次课）" gist="FDE 交付评审会：闪电路演 → 数据揭晓 → 导师质询 → 当堂改进">
          <Steps items={[
            { t: "课前", d: "组长准备 90 秒汇报，按四步讲：用户问题证据、本体一张图、一次证伪与修正、现场演示；组员确认自己的分工已填好。" },
            { t: "闪电路演", d: "8 组按组号上台，每组 90 秒，大屏自动计时。没上台的同学在本次课页面选正在讲的组，能试用就先试用，再挑一个带依据的问题。" },
            { t: "数据揭晓", d: "大屏亮出全班共性问题和每组被问最多的问题类型；老师选 2 组接受产业导师与 AI 评委团深度质询（屏幕上只显示“产业导师”）。" },
            { t: "当堂改进", d: "每组写一条“改什么 + 凭哪条证据”，组员按分工各认领一项；没被选中的组对照导师课前写好的书面点评来改。" },
            { t: "收尾", d: "做后测、写反思、完成 AI 使用申报；课后到成长档案提交 V1.0。" },
          ]} />
        </Topic>
        <Topic id="award" no="12" title="参赛获奖登记" gist="附证书或公示链接，老师审核后进档案">
          <Steps items={[
            { t: "登记", d: "“成长档案”→ 参赛与获奖 → 登记，填赛事、级别、等次、日期。" },
            { t: "佐证", d: "获奖必须附证书图片或公示链接；审核通过后进入荣誉馆，不计入课程成绩。" },
          ]} />
        </Topic>
        <Topic id="faq" no="13" title="常见问题" gist="忘记密码、3D 打不开、积分不足……">
          <Steps items={[
            { t: "忘记密码", d: "找任课老师在后台“账号管理”里重置。" },
            { t: "3D 园区很卡", d: "园区右上角切换为平面视图，内容和功能一样；日常上课不需要打开 3D。" },
            { t: "提示“积分不足”", d: "AI 对话会扣积分。找老师补充，或在账户中心绑定自己的 API Key。" },
            { t: "我还没有小组", d: "等组长把你加进去，或者自己当组长（见第 05 节）。" },
            { t: "评委团提示“使用题库质询”", d: "当时没有可用的模型，题目来自内置题库，照常回应。" },
          ]} />
          <p className="gd-p">还有问题：看 <Link href="/agents" style={{ color: "#0E7490" }}>智能体与数据治理说明</Link>，或直接问任课老师。</p>
        </Topic>
      </div>
      <style dangerouslySetInnerHTML={{ __html: `
        .guide{display:grid;gap:12px;max-width:1080px}
        .gd-hero{border-radius:24px;padding:24px 28px;display:grid;gap:16px;position:relative}
        .gd-flow{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;position:relative}
        .gd-flow:before{content:"";position:absolute;left:8%;right:8%;top:26px;height:2px;background:linear-gradient(90deg,#4F6BED,#38D6FF);opacity:.6}
        .gd-node{position:relative;display:grid;justify-items:center;text-align:center;gap:4px}
        .gd-node b{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;font-family:Consolas,monospace;font-size:17px;background:#0c0f2a;border:2px solid #38D6FF;color:#0E7490;box-shadow:0 0 18px rgba(56,214,255,.35)}
        .gd-nt{font-weight:800;font-size:16px;color:var(--ink)}.gd-nd{font-size:13.5px;color:var(--mut);line-height:1.5}
        .gd-rule{font-size:15px;color:var(--ink);padding:12px 16px;border-radius:14px;background:rgba(124,107,255,.14);border:1px solid rgba(124,107,255,.35)}
        .gd-rule span{color:#0E7490;font-weight:800;margin-right:10px}
        .gd-print{position:absolute;top:18px;right:20px;border:1px solid var(--line);background:var(--card2);color:var(--ink);font:inherit;font-size:13.5px;padding:6px 12px;border-radius:10px;cursor:pointer;display:none}
        .gd-hero:hover .gd-print{display:block}
        .gd-topic{border-radius:18px;padding:0;scroll-margin-top:90px}
        .gd-topic summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:14px;padding:14px 20px}
        .gd-topic summary::-webkit-details-marker{display:none}
        .gd-topic summary:after{content:"+";margin-left:auto;font-size:22px;color:var(--mut);transition:transform .2s}
        .gd-topic[open] summary:after{transform:rotate(45deg)}
        .gd-topic[open]{border-color:rgba(56,214,255,.4)}
        .gd-no{font-family:Consolas,monospace;font-size:18px;background:linear-gradient(90deg,#4F6BED,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent;flex:none}
        .gd-tt{font-weight:800;font-size:17px;flex:none}.gd-gist{font-size:14.5px;color:var(--mut);min-width:0}
        .gd-body{padding:0 20px 18px 56px;display:grid;gap:12px}
        .gd-steps{margin:0;padding:0;list-style:none;display:grid;gap:8px}
        .gd-steps li{display:flex;gap:10px;align-items:flex-start;font-size:15px;line-height:1.75}
        .gd-steps li>span{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-family:Consolas,monospace;font-size:13px;border:1.5px solid #38D6FF;color:#0E7490;margin-top:2px}
        .gd-k{color:#0E7490}.gd-p{font-size:15px;line-height:1.75;margin:0}
        .gd-chain{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
        .gd-chain div{display:flex;align-items:center;gap:6px;padding:6px 10px;border-radius:10px;background:var(--card2);border:1px solid var(--line);font-size:14px}
        .gd-chain div:not(:last-child):after{content:"→";margin-left:6px;color:var(--cyan)}
        .gd-chain b{font-family:Consolas,monospace;color:#0E7490}
        .gd-pdca{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
        .gd-pdca div{display:grid;gap:2px;padding:12px;border-radius:14px;background:var(--card2);border:1px solid var(--line)}
        .gd-pdca b{font-family:Consolas,monospace;font-size:26px;background:linear-gradient(90deg,#4F6BED,#38D6FF);-webkit-background-clip:text;background-clip:text;color:transparent}
        .gd-team{display:flex;gap:16px;align-items:center;font-size:14.5px;color:var(--mut)}
        .gd-team svg{width:150px;flex:none}
        .gd-team line{stroke:rgba(139,123,255,.6);stroke-width:9;stroke-linecap:round}
        .gd-team circle{fill:rgba(255,255,255,.12);stroke:rgba(255,255,255,.4);stroke-width:1.5}.gd-team circle.lead{fill:rgba(255,209,138,.35);stroke:#FFD18A}
        .gd-do{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .gd-do>div{padding:12px 14px;border-radius:14px;font-size:14.5px;line-height:1.8}
        .gd-do .ok{background:rgba(126,226,168,.12);border:1px solid rgba(126,226,168,.35)}.gd-do .no{background:rgba(255,120,120,.1);border:1px solid rgba(255,120,120,.35)}
        .gd-do ul{margin:4px 0 0;padding-left:20px}
        @media (max-width:900px){.gd-flow,.gd-pdca{grid-template-columns:1fr 1fr}.gd-flow:before{display:none}.gd-do{grid-template-columns:1fr}.gd-gist{display:none}}
        @media print{.no-print{display:none!important}.gd-topic{break-inside:avoid}.gd-topic summary:after{display:none}.gd-no,.gd-pdca b{color:#000!important;-webkit-text-fill-color:#000}}
      ` }} />
    </LearnChrome>
  );
}
