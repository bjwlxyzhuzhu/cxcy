// 学期选项：不再手填起止日期，按“学年 + 第一 / 第二学期”从下拉框选。
// 范围：当前学年往前 3 年、往后 5 年。起止日期自动推出（覆盖全年、不留空档），成长报告按它切分时间窗口：
//   第一学期 9 月 1 日 — 次年 2 月 14 日；第二学期 次年 2 月 15 日 — 次年 8 月 31 日。
export type SemesterOption = { name: string; start_date: string; end_date: string };

/** 当前学年的起始年份（北京时间，8 月起算新学年） */
export function currentAcademicYear(now = new Date()): number {
  const bj = new Date(now.getTime() + 8 * 3600_000);
  return bj.getUTCMonth() >= 7 ? bj.getUTCFullYear() : bj.getUTCFullYear() - 1;
}

export function semesterOptions(now = new Date()): SemesterOption[] {
  const base = currentAcademicYear(now);
  const out: SemesterOption[] = [];
  for (let y = base - 3; y <= base + 5; y++) {
    out.push({ name: `${y}–${y + 1} 学年第一学期`, start_date: `${y}-09-01`, end_date: `${y + 1}-02-14` });
    out.push({ name: `${y}–${y + 1} 学年第二学期`, start_date: `${y + 1}-02-15`, end_date: `${y + 1}-08-31` });
  }
  return out;
}

/** 今天所在的学期名称 */
export function currentSemesterName(now = new Date()): string {
  const d = new Date(now.getTime() + 8 * 3600_000).toISOString().slice(0, 10);
  return semesterOptions(now).find((s) => s.start_date <= d && d <= s.end_date)?.name || semesterOptions(now)[6].name;
}
