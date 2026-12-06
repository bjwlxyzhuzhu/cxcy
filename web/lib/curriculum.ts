// 课程与生命线（前后端共用的纯数据，不含服务端代码）
// 《创新创业基础》44 课时 = 理论 30 + 上机 14；每次 2 课时，共 22 次课（理论 15、上机 7）。
// 22 次课把学生带过“智能体作品生命线”的 9 个阶段；课程结束后档案不关闭，学生继续补应用与参赛获奖。
// 理论课用 BOPPPS 六环节，上机课用 PDCA 闯关（研、演、评、改）。

export type StageKey = "direction" | "topic" | "research" | "design" | "develop" | "deploy" | "apply" | "evaluate" | "compete";
export type Stage = { no: number; key: StageKey; label: string; icon: string; color: string; goal: string; doneWhen: string };

export const STAGES: Stage[] = [
  { no: 1, key: "direction", label: "定方向", icon: "🧭", color: "#0E7490", goal: "想清楚自己对哪个方向感兴趣、有什么基础", doneWhen: "完成第 2 次课的方向选择，或教师确认方向卡" },
  { no: 2, key: "topic", label: "选题", icon: "🎯", color: "#0369A1", goal: "从区域产业里找到一个值得做的真实问题", doneWhen: "项目的赛道画像已认证" },
  { no: 3, key: "research", label: "调研", icon: "🔍", color: "#1D4ED8", goal: "用真实访谈找到用户真正在意的事", doneWhen: "HMW 问题已认证（引用了用户原话）" },
  { no: 4, key: "design", label: "设计", icon: "📐", color: "#4338CA", goal: "设计智能体：角色、知识、流程、评测指标", doneWhen: "产品任务书 / 智能体设计书已认证" },
  { no: 5, key: "develop", label: "开发", icon: "🛠", color: "#6D28D9", goal: "做出能运行的智能体 V0.1", doneWhen: "作品库里提交了带链接的作品版本，或 V0.1 已发布" },
  { no: 6, key: "deploy", label: "部署", icon: "🚀", color: "#A21CAF", goal: "部署上线，让真实用户能用上", doneWhen: "教师打开链接确认“已部署”" },
  { no: 7, key: "apply", label: "应用", icon: "👥", color: "#B45309", goal: "真实用户试用，拿到证据", doneWhen: "测试报告与证据已认证，或教师确认应用记录" },
  { no: 8, key: "evaluate", label: "评价", icon: "⚖️", color: "#C2410C", goal: "用证据决定保留、修改还是放弃，迭代到 V1.0", doneWhen: "V0.2 源于已认证决策，或教师确认评审迭代记录" },
  { no: 9, key: "compete", label: "参赛获奖", icon: "🏆", color: "#15803D", goal: "带着作品参赛、落地，长期积累成果", doneWhen: "教师审核通过一条参赛或获奖记录" },
];
/** 园区屋顶粉彩色（与 9 个阶段一一对应，园区 3D 与时间轴共用） */
export const ROOF = ["#7DD3FC", "#FDBA74", "#5EEAD4", "#F9A8D4", "#FCA5A5", "#93C5FD", "#C4B5FD", "#FDE047", "#86EFAC"];
export const stageOf = (key: string) => STAGES.find((s) => s.key === key);

export type SessionType = "theory" | "lab";
export type Session = {
  no: number; type: SessionType; stage: StageKey; title: string;
  outputs: string;                         // 本次留下的学习数据
  link?: { label: string; href: string };  // 本次主要用到的模块
  test?: "pre" | "post";                   // 证据意识前测 / 后测
  open?: boolean;                          // 公开课
};

export const SESSIONS: Session[] = [
  { no: 1, type: "theory", stage: "direction", title: "课程导入：像 FDE 一样驻场——AI+ 时代的创新创业", outputs: "方向自评（基线）、证据意识前测", test: "pre" },
  { no: 2, type: "theory", stage: "direction", title: "创新思维与创业者画像", outputs: "五力自评、兴趣方向", link: { label: "选题匹配", href: "/apply/topic" } },
  { no: 3, type: "theory", stage: "topic", title: "机会识别与区域产业：钛材、周秦文化、文旅", outputs: "机会清单", link: { label: "案例库", href: "/learn/cases" } },
  { no: 4, type: "theory", stage: "topic", title: "选题评估：痛点、赛道、可行性", outputs: "选题评估表", link: { label: "政策库", href: "/learn/policy" } },
  { no: 5, type: "lab", stage: "topic", title: "选题工作坊：领取 FDE 真实项目 + 本体拼图 + 组队立项", outputs: "立项卡、FDE 项目任务书（需求方、场景、验收标准）", link: { label: "项目工作台", href: "/studio" } },
  { no: 6, type: "theory", stage: "research", title: "用户洞察与访谈方法", outputs: "访谈提纲", link: { label: "理论知识", href: "/learn/theory" } },
  { no: 7, type: "theory", stage: "research", title: "问题定义（HMW）、市场与竞品", outputs: "问题陈述 v1", link: { label: "项目本体", href: "/apply/ontology" } },
  { no: 8, type: "lab", stage: "research", title: "访谈整理 → 生成数字用户群", outputs: "访谈原始记录、数字用户画像（带原话出处）", link: { label: "分身工坊", href: "/apply/twin" } },
  { no: 9, type: "theory", stage: "design", title: "创意生成与方案设计", outputs: "方案草图", link: { label: "案例库", href: "/learn/cases" } },
  { no: 10, type: "theory", stage: "design", title: "商业模式画布与价值主张", outputs: "画布 v1", link: { label: "模板库", href: "/learn/templates" } },
  { no: 11, type: "lab", stage: "design", title: "智能体设计：角色、知识、流程、评测指标", outputs: "智能体设计书", link: { label: "项目工作台", href: "/studio" } },
  { no: 12, type: "theory", stage: "develop", title: "原型与 MVP、AI 应用开发路径", outputs: "开发计划", link: { label: "理论知识", href: "/learn/theory" } },
  { no: 13, type: "lab", stage: "develop", title: "智能体开发 Ⅰ：搭出可运行的 V0.1", outputs: "作品链接 V0.1 + 截图", link: { label: "上传作品", href: "/me/archive#works" } },
  { no: 14, type: "lab", stage: "develop", title: "智能体开发 Ⅱ：接入知识库与工具", outputs: "作品链接 V0.2、自测记录", link: { label: "上传作品", href: "/me/archive#works" } },
  { no: 15, type: "theory", stage: "deploy", title: "部署上线、数据安全与 AI 伦理", outputs: "合规自查表", link: { label: "合规说明", href: "/compliance" } },
  { no: 16, type: "lab", stage: "deploy", title: "部署上线，邀请真实用户试用", outputs: "部署地址、真实试用登记", link: { label: "成长档案", href: "/me/archive#works" } },
  { no: 17, type: "theory", stage: "apply", title: "真实验证与证据", outputs: "验证计划", link: { label: "项目本体", href: "/apply/ontology" } },
  { no: 18, type: "lab", stage: "apply", title: "虚实融合验证：数字用户群交锋 + 现实验证", outputs: "假设、交锋、证据、修正", link: { label: "虚实对局", href: "/apply/arena" } },
  { no: 19, type: "theory", stage: "evaluate", title: "迭代决策与商业模式修正", outputs: "画布 v2、迭代决策记录", link: { label: "专家打磨", href: "/apply/expert" } },
  { no: 20, type: "theory", stage: "evaluate", title: "FDE 交付评审会：闪电路演、数据揭晓与产业导师质询", outputs: "前后测、同伴提问、全班共性问题、导师点评、当堂改进、作品 V1.0", link: { label: "作品广场", href: "/works" }, open: true },
  { no: 21, type: "theory", stage: "compete", title: "路演表达与答辩", outputs: "路演页、答辩记录", link: { label: "模拟答辩", href: "/apply/defense" } },
  { no: 22, type: "theory", stage: "compete", title: "复盘成长与参赛规划", outputs: "证据意识后测、五力终评、复盘、参赛计划", test: "post" },
];

export const HOURS = { theory: SESSIONS.filter((s) => s.type === "theory").length * 2, lab: SESSIONS.filter((s) => s.type === "lab").length * 2 };

/** 证据意识前后测（单选，每题 1 分）。第 1 次课前测、第 22 次课后测；公开课当堂用前 3 题。 */
export type TestItem = { q: string; options: string[]; answer: number };
export const EVIDENCE_TEST: TestItem[] = [
  { q: "访谈中用户说“这个想法挺好的，我应该会用”，这说明：", options: ["需求已被证实", "只是态度，还需要行为证据（如付费、试用、预约）", "可以开始量产", "不需要再调研"], answer: 1 },
  { q: "你的智能体在 10 位同学中试用，9 位说好用。下一步最该做的是：", options: ["直接参赛", "找真实目标用户试用，并记录使用数据", "增加更多功能", "请老师打分"], answer: 1 },
  { q: "以下哪条最能作为“用户愿意付费”的证据？", options: ["问卷里 80% 选“愿意”", "竞品融资了", "3 位用户预付了定金", "团队成员都觉得值"], answer: 2 },
  { q: "AI 帮你生成了一份市场规模数据，你应该：", options: ["直接写进计划书", "核对出处，找不到来源就不用", "换一个 AI 再问一次", "把数字改大一点更有说服力"], answer: 1 },
  { q: "测试结果推翻了你的核心假设，最好的做法是：", options: ["隐瞒结果", "换一批更友好的用户重测", "记录证伪结果，修正假设后再验证", "放弃整个项目"], answer: 2 },
  { q: "评委问“你怎么知道用户需要这个？”，最有力的回答是：", options: ["“我们团队讨论过”", "“AI 分析认为有需要”", "“我们访谈了 12 位用户，其中 8 位提到……，原话是……”", "“这是大趋势”"], answer: 2 },
];

/** 方向选择（第 2 次课）：区域产业 + 其他 */
export const DIRECTIONS = [
  { key: "titanium", label: "钛及钛合金产业链" },
  { key: "bronze", label: "青铜器与周秦文化" },
  { key: "tourism", label: "文旅融合" },
  { key: "campus", label: "校园与民生服务" },
  { key: "other", label: "其他方向" },
];

export const WORK_STAGE_LABEL: Record<string, string> = { design: "设计中", develop: "开发中", deployed: "已部署", in_use: "应用中" };
export const REVIEW_LABEL: Record<string, { label: string; color: string }> = {
  submitted: { label: "待教师确认", color: "#B45309" },
  confirmed: { label: "教师已确认", color: "#15803D" },
  rejected: { label: "已退回", color: "#B91C1C" },
};
export const AWARD_LEVEL_LABEL: Record<string, string> = { school: "校级", city: "市级", province: "省级", national: "国家级", other: "其他" };
