-- 0015 前 19 次课“线下已完成”补录标记（2026-12-06）
-- 平台在第 20 次课前后才投入使用，前 19 次课学生已在线下上完。
-- 组长录入项目说明（项目情景）后，系统给该组每位成员补一条“第 1–19 次课 · 线下已完成”的标记：
--   - 只记“这次课已上过”，不写任何作答、分数、反思或 AI 申报；
--   - 课程进度把它算作已完成，但单独标注“线下完成 · 系统补录”；
--   - 前后测、五力、参与率等统计不计入补录，仍只认学生本人的真实作答。
create table if not exists session_backfills (
  user_id text not null references users(id) on delete cascade,
  session_no integer not null check (session_no between 1 and 22),
  project_id text references projects(id) on delete set null,
  reason text not null default '线下已完成 · 系统补录',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  primary key (user_id, session_no)
);
create index if not exists idx_session_backfills_session on session_backfills(session_no);

-- 已经录入项目说明的项目：给现有成员补上（与之后在平台上录入时的规则一致）
with recursive n(s) as (select 1 union all select s + 1 from n where s < 19)
insert or ignore into session_backfills (user_id, session_no, project_id)
select m.user_id, n.s, p.id
from projects p join project_members m on m.project_id = p.id cross join n
where trim(coalesce(p.scenario, '')) <> '';
