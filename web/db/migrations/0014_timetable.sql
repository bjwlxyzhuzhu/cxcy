-- 0014 教师课表（2026-12-04）
-- 教师上传学校课表截图，由视觉模型识别出“星期 / 节次 / 周次 / 班级 / 教室 / 课程”，核对修改后保存成自己的课表；
-- 平台据此排出整学期的上课日程（第几次课在哪天）。截图本身不保存，也不识别、不保存任何人的姓名。
create table if not exists timetable_entries (
  id text primary key default (lower(hex(randomblob(8)))),
  owner_id text not null references users(id) on delete cascade,
  term_id text references terms(id) on delete cascade,
  course text not null default '',
  class text not null default '',
  weekday integer not null check (weekday between 1 and 7),
  period_start integer not null check (period_start between 1 and 16),
  period_end integer not null check (period_end between 1 and 16),
  weeks text not null default '1-16',          -- 如“1-16”“1-8,10-16”“2-16双”
  room text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_timetable_owner on timetable_entries(owner_id, term_id);

-- 每位教师每个学期“第 1 周周一”的日期（学校开学日与学期名义起始日常常不同）
create table if not exists timetable_terms (
  owner_id text not null references users(id) on delete cascade,
  term_id text not null references terms(id) on delete cascade,
  week1 text not null,                         -- YYYY-MM-DD（第 1 周的周一）
  primary key (owner_id, term_id)
);
