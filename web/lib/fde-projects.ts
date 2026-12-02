// FDE 真实项目库（前后端共用的纯数据）：5 个来自真实需求方的项目，第 5 次课由各团队领取立项。
// 这里只写需求方类型、场景和待团队与需求方确认的问题，不写任何成果数据；验收标准由团队与需求方商定后填入任务书。
export type FdeProject = { key: string; name: string; client: string; scene: string; need: string; region: string; ideology: string; icon: string };

export const FDE_PROJECTS: FdeProject[] = [
  { key: "titanium-screw", name: "钛合金螺丝", icon: "🔩", client: "本地钛及钛合金紧固件生产企业", scene: "钛合金螺丝的生产质检、选型与客户服务", need: "企业在钛合金螺丝的质检、选型或客户服务中遇到的真实问题是什么？智能体能在哪个环节帮上忙？（待与需求方确认）", region: "钛及钛合金产业链", ideology: "工匠精神与质量责任" },
  { key: "bronze-ring", name: "青铜纹样戒指", icon: "💍", client: "文创企业 / 文博单位", scene: "周秦青铜器纹样的数字化设计与文创首饰定制", need: "消费者和文创方在纹样选择、寓意讲解、个性定制中遇到的真实问题是什么？（待与需求方确认）", region: "青铜器与周秦文化", ideology: "文化自信" },
  { key: "primary-science", name: "小学科学探究平台", icon: "🔬", client: "小学（科学教研组）", scene: "小学科学课的探究活动设计、课堂实施与评价", need: "科学老师组织探究活动、学生记录与评价时遇到的真实问题是什么？（待与需求方确认）", region: "基础教育服务", ideology: "负责任的创新（面向未成年人）" },
  { key: "micro-major", name: "微专业选报与评估", icon: "🎓", client: "高校教务 / 微专业管理部门", scene: "学生微专业选报指导与学习成效评估", need: "学生选报微专业、学院评估微专业成效时遇到的真实问题是什么？（待与需求方确认）", region: "高校教学服务", ideology: "公平公正与数据伦理" },
  { key: "community-patrol", name: "社区巡检上报系统", icon: "🏘", client: "街道 / 社区（网格化管理）", scene: "网格员日常巡检、隐患上报与处置跟踪", need: "网格员巡检、上报、跟踪处置时遇到的真实问题是什么？（待与需求方确认）", region: "基层治理与公共服务", ideology: "公共安全与社会责任" },
];
export const fdeProjectOf = (key: string) => FDE_PROJECTS.find((p) => p.key === key) || null;
