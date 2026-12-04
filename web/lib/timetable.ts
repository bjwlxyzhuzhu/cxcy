// 课表的纯数据工具（前后端共用）：周次解析、第 1 周周一推算、整学期上课日程展开。
export type TtRow = { id?: string; course: string; class: string; weekday: number; period_start: number; period_end: number; weeks: string; room: string };

export const WEEKDAYS = ["", "周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/** “1-8,10-16”“2-16双”“1-15单”“3,5,7” → 周次数组（1–30） */
export function parseWeeks(s: string): number[] {
  const out = new Set<number>();
  const txt = String(s || "").replace(/[，、；;]/g, ",").replace(/[～~—–至到]/g, "-").replace(/周|第/g, "").replace(/\s+/g, "");
  for (const seg of txt.split(",")) {
    if (!seg) continue;
    const odd = /单/.test(seg), even = /双/.test(seg);
    const m = /^(\d{1,2})(?:-(\d{1,2}))?/.exec(seg.replace(/[()（）单双]/g, ""));
    if (!m) continue;
    const a = Number(m[1]), b = Number(m[2] || m[1]);
    for (let w = Math.min(a, b); w <= Math.max(a, b) && w <= 30; w++) {
      if (w < 1) continue;
      if (odd && w % 2 === 0) continue;
      if (even && w % 2 === 1) continue;
      out.add(w);
    }
  }
  return [...out].sort((x, y) => x - y);
}

/** 学期起始日所在那一周的周一（YYYY-MM-DD） */
export function mondayOf(date: string): string {
  const d = new Date(date + "T00:00:00Z");
  if (isNaN(d.getTime())) return date;
  const wd = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() - (wd - 1));
  return d.toISOString().slice(0, 10);
}

function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export type Lesson = { no: number; date: string; week: number; weekday: number; period_start: number; period_end: number; course: string; class: string; room: string };

/** 按第 1 周周一，把课表展开成整学期的上课日程（按日期、节次排序并编号“第 n 次课”） */
export function expandLessons(rows: TtRow[], week1: string): Lesson[] {
  const all: Omit<Lesson, "no">[] = [];
  for (const r of rows) {
    for (const w of parseWeeks(r.weeks)) {
      all.push({ date: addDays(week1, (w - 1) * 7 + (r.weekday - 1)), week: w, weekday: r.weekday, period_start: r.period_start, period_end: r.period_end, course: r.course, class: r.class, room: r.room });
    }
  }
  all.sort((a, b) => a.date.localeCompare(b.date) || a.period_start - b.period_start);
  return all.map((l, i) => ({ ...l, no: i + 1 }));
}

/** 把模型或表单给的一行整理成合法课表行；不合法返回 null */
export function cleanRow(x: unknown): TtRow | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const s = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
  const i = (v: unknown) => Math.round(Number(v));
  const weekday = i(o.weekday), ps = i(o.period_start), pe = i(o.period_end ?? o.period_start);
  if (!(weekday >= 1 && weekday <= 7) || !(ps >= 1 && ps <= 16) || !(pe >= 1 && pe <= 16)) return null;
  const weeks = s(o.weeks, 40) || "1-16";
  if (!parseWeeks(weeks).length) return null;
  return { course: s(o.course, 40), class: s(o.class, 60), weekday, period_start: Math.min(ps, pe), period_end: Math.max(ps, pe), weeks, room: s(o.room, 40) };
}
