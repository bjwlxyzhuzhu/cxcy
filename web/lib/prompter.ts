// 课堂大屏“讲稿提示 + 进度”（2026-12-07）：老师上课没有板书，把每个环节要说的要点、学生要做的事、平台在做什么投在大屏上。
// 纯数据推导，前后端共用：有逐分钟流程（如第 20 次公开课）就按流程；没有的按课型套用模板——
//   理论课 BOPPPS（2 课时 90 分钟）、上机课 PDCA（90 分钟），要点全部取自本节课已有的课堂内容（导入、目标、任务、核心观点、思政、课后任务）。
import { SESSIONS } from "./curriculum";
import { contentOf } from "./session-content";
import { extraOf } from "./session-extra";

export type Segment = { from: number; to: number; step: string; say: string[]; student: string; machine?: string; mentor?: string };

const dash = (s?: string) => (!s || s === "—" ? "" : s);

/** 本节课的环节列表（分钟区间 + 老师要点 + 学生活动 + 平台 / 导师） */
export function segmentsOf(no: number): Segment[] {
  const ss = SESSIONS.find((x) => x.no === no);
  const ct = contentOf(no);
  if (!ss || !ct) return [];
  const ex = extraOf(no);

  // 有逐分钟流程的课：直接按流程，老师要点按“；”拆成几条
  if (ct.timeline?.length) {
    return ct.timeline.map((t) => {
      const [a, b] = t.at.replace(/′/g, "").split(/[–-]/).map((x) => Number(x));
      const say = dash(t.teacher).split(/[；;]/).map((x) => x.trim()).filter(Boolean);
      if (t.step.startsWith("B")) say.unshift(ct.hook.scene, `提问：${ct.hook.q}`);
      if (t.step.startsWith("O")) say.push(...ct.goals);
      if (t.step.startsWith("S")) say.unshift(`核心观点：${ct.core}`);
      if (!say.length) say.push(dash(t.student) ? `请同学们：${t.student}` : t.step); // 老师不用讲的环节，大屏提示学生要做的事
      return { from: a || 0, to: b || a || 0, step: t.step, say: [...new Set(say)], student: dash(t.student), machine: dash(t.machine), mentor: dash(t.mentor) };
    });
  }

  const head: Segment[] = [
    { from: 0, to: 5, step: "B 导入", say: [ct.hook.scene, `提问：${ct.hook.q}`, ...(ex?.pre ? [`回顾课前任务：${ex.pre}`] : [])], student: `手机作答：${ct.hook.q}`, machine: "作答分布实时上屏" },
    { from: 5, to: 8, step: "O 目标", say: ct.goals, student: "听清本节课要做成的事" },
  ];
  const tail = (from: number): Segment[] => [
    { from, to: 86, step: "S 总结", say: [`核心观点：${ct.core}`, ...(ex?.values ? [`思政一句：${ex.values}`] : [])], student: "一句话反思，完成 AI 使用申报", machine: "反思条数上屏" },
    { from: 86, to: 90, step: "布置", say: ex?.post ? [`课后任务：${ex.post}`] : ["布置课后任务"], student: ex?.post || "领取课后任务" },
  ];

  if (ss.type === "lab" && ct.pdca) {
    const p = ct.pdca;
    return [
      ...head,
      { from: 8, to: 25, step: `P ${p.p.title}`, say: [p.p.prompt, ...(p.p.chips.length ? [`可参考：${p.p.chips.join("、")}`] : [])], student: p.p.prompt, machine: "各组 PDCA 进度上屏" },
      { from: 25, to: 55, step: `D ${p.d.title}`, say: [p.d.prompt, ...(p.judge ? ["需要时请 AI 评委团质询（只提问、不打分）"] : [])], student: p.d.prompt, machine: p.judge ? "AI 评委团质询" : "过程记录自动存证" },
      { from: 55, to: 70, step: `C ${p.c.title}`, say: [p.c.prompt, "巡视追问：证据从哪来？"], student: p.c.prompt },
      { from: 70, to: 82, step: `A ${p.a.title}`, say: [p.a.prompt, ...(p.rounds > 1 ? [`本节共 ${p.rounds} 轮，处理完锁定，下一轮新开`] : [])], student: p.a.prompt, machine: "改进写入版本链" },
      ...tail(82),
    ];
  }

  const quiz = ct.quiz?.length || 0;
  const mid: Segment[] = [];
  let t = 8;
  if (quiz) { mid.push({ from: t, to: t + 7, step: "P 前测", say: [`先测起点：${quiz} 道证据意识题，不计分`], student: `完成 ${quiz} 道前测题`, machine: "前测分布上屏" }); t += 7; }
  const endPart = quiz ? 70 : 78;
  mid.push({
    from: t, to: endPart, step: "P 参与",
    say: ct.tasks.length ? ct.tasks.map((k) => k.prompt) : ["组织小组讨论，把本节方法用到自己的项目上"],
    student: ct.tasks.length ? ct.tasks.map((k) => k.prompt).join("；") : "小组讨论并记录",
    machine: ss.link ? `用到：${ss.link.label}` : undefined,
  });
  if (quiz) mid.push({ from: 70, to: 78, step: "P 后测", say: ["同样的题再做一次，看看变化"], student: `完成 ${quiz} 道后测题`, machine: "前后测对比上屏" });
  return [...head, ...mid, ...tail(78)];
}

/** 按已上课分钟数找当前环节（超出最后一段时停在最后一段） */
export function segmentAt(segs: Segment[], minute: number): number {
  if (!segs.length) return -1;
  const i = segs.findIndex((s) => minute >= s.from && minute < s.to);
  return i >= 0 ? i : minute < segs[0].from ? 0 : segs.length - 1;
}
