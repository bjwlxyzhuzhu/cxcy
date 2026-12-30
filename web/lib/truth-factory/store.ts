import "server-only";
import { sqlite, type Sqlite } from "@/lib/db";
import { classScope, scopeClassOptions } from "@/lib/classes";
import { isTeacherSync } from "@/lib/ontology/engine";
import { createEngine } from "./engine.js";

/** 《真相工厂》：联机引擎单例、学习记录读写、班级权限 */
export type Answer = { id: string; c: number; ok: boolean; e: number };
export type Round = { uid: string; cls: string; group: number | null; role: string; caseId: string; win: boolean; crack: number; save: number; qs: Answer[] };
export const ABILITIES = ["追问依据", "分清先后与因果", "分清事实与意见", "找出共同原因"];

export function saveRound(r: Round) {
  sqlite().prepare(
    "insert into truth_factory_rounds (user_id, class, mode, group_no, role, case_id, win, asked, correct, cracked, saved, answers) values (?,?,?,?,?,?,?,?,?,?,?,?)"
  ).run(r.uid, r.cls, r.group ? "team" : "solo", r.group, r.role, r.caseId, r.win ? 1 : 0, r.qs.length, r.qs.filter((q) => q.ok).length, r.crack, r.save, JSON.stringify(r.qs));
}

type Engine = ReturnType<typeof createEngine>;
const g = globalThis as unknown as { __truthFactory?: Engine };
export const engine = (): Engine => (g.__truthFactory ??= createEngine({ onRound: saveRound }));

export type Me = { id: string; name: string; cls: string; teacher: boolean };
export function whoami(c: Sqlite, id: string, account: string): Me {
  const p = c.prepare("select name, class from profiles where id = ?").get(id) as { name: string | null; class: string | null } | undefined;
  const name = (p?.name || account || "同学").replace(/[<>&"]/g, "").slice(0, 8);
  return { id, name, cls: p?.class || "", teacher: isTeacherSync(c, id) };
}

/** 教师要看的班级：指定的（须在权限内）→ 唯一的班 → 正在玩的班 → 第一个班；没有权限返回 null */
export function pickClass(c: Sqlite, me: Me, want: string): { cls: string; options: string[] } | null {
  if (!me.teacher) return { cls: me.cls, options: [] };
  const options = scopeClassOptions(c, classScope(c, me.id));
  if (want) return options.includes(want) ? { cls: want, options } : null;
  if (options.length <= 1) return { cls: options[0] || "", options };
  return { cls: engine().active().find((x: string) => options.includes(x)) || options[0], options };
}

export type Row = { uid: string; name: string; student_no: string; g: string; n: number; first: number; last: number; crack: number; save: number; k: [number, number][]; weak: number; at: string };
/** 按学生汇总：第一局与最近一局正确率、四种能力答对/遇到次数 */
export function summary(c: Sqlite, where: { cls: string } | { uid: string }): Row[] {
  const [sql, v] = "uid" in where ? ["r.user_id = ?", where.uid] : ["r.class = ? and p.role = 'student'", where.cls];
  const rows = c.prepare(
    `select r.*, p.name, coalesce(p.student_no, u.account) student_no from truth_factory_rounds r join users u on u.id = r.user_id join profiles p on p.id = r.user_id where ${sql} order by r.id`
  ).all(v) as { user_id: string; name: string | null; student_no: string; group_no: number | null; asked: number; correct: number; cracked: number; saved: number; answers: string; created_at: string }[];
  const m = new Map<string, Row>();
  for (const r of rows) {
    const pct = Math.round((r.correct / Math.max(1, r.asked)) * 100);
    let x = m.get(r.user_id);
    if (!x) { x = { uid: r.user_id, name: r.name || r.student_no, student_no: r.student_no, g: "单人", n: 0, first: pct, last: pct, crack: 0, save: 0, k: [[0, 0], [0, 0], [0, 0], [0, 0]], weak: -1, at: "" }; m.set(r.user_id, x); }
    x.n++; x.last = pct; x.crack += Number(r.cracked); x.save += Number(r.saved); x.at = r.created_at;
    if (r.group_no) x.g = String(r.group_no);
    for (const q of JSON.parse(r.answers) as Answer[]) if (x.k[q.e]) { x.k[q.e][1]++; if (q.ok) x.k[q.e][0]++; }
  }
  const out = [...m.values()];
  for (const x of out) { let low = 0.75; x.k.forEach(([a, b], i) => { if (b && a / b < low) { low = a / b; x.weak = i; } }); }
  return out.sort((a, b) => (Number(a.g) || 99) - (Number(b.g) || 99) || a.student_no.localeCompare(b.student_no));
}
