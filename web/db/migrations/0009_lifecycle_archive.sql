-- 0009 长期成长档案：44 课时 22 次课的作答、PDCA 闯关轮次、生命线 9 阶段里程碑、智能体作品库、参赛与获奖。
-- 档案挂在学生账号上（跨学期、跨课程）；作品只存链接与截图，不托管学生作品；
-- 作品“已部署”、应用记录、参赛获奖必须由教师确认后才计入。获奖只进档案与荣誉馆，不进课程成绩。

-- ① 课次作答：选择、短填、证据意识前后测、反思。前后测提交后不能改。
create table if not exists session_answers (
  id integer primary key autoincrement,
  user_id text not null references users(id) on delete cascade,
  session_no integer not null check (session_no between 1 and 22),
  item_key text not null,                       -- 如 pre_test / post_test / choice / reflect / direction
  answer jsontext not null default '{}',
  score real,                                   -- 只有客观题（前后测）由平台按答案判分，其余为空
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique (user_id, session_no, item_key)
);
create index if not exists idx_session_answers_session on session_answers(session_no, item_key);

-- ② PDCA 闯关轮次（上机课）：每轮计划 → 执行 → 检查 → 处理；处理完成后锁定，下一轮新建一行（版本不覆盖）
create table if not exists pdca_rounds (
  id text primary key default (lower(hex(randomblob(8)))),
  project_id text references projects(id) on delete cascade,
  user_id text not null references users(id) on delete cascade,
  session_no integer not null check (session_no between 1 and 22),
  round_no integer not null default 1,
  phase text not null default 'p' check (phase in ('p','d','c','a','done')),
  plan text not null default '',
  do_note text not null default '',
  check_result text check (check_result in ('achieved','not_achieved','insufficient')),
  check_basis text not null default '',
  act_note text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_pdca_user on pdca_rounds(user_id, session_no, round_no);
create index if not exists idx_pdca_project on pdca_rounds(project_id, session_no);

-- ③ 生命线里程碑：学生就某一阶段提交说明与佐证，教师确认（定方向、应用记录、评价等无法自动判定的部分）
create table if not exists lifecycle_milestones (
  id text primary key default (lower(hex(randomblob(8)))),
  user_id text not null references users(id) on delete cascade,
  project_id text references projects(id) on delete set null,
  stage text not null check (stage in ('direction','topic','research','design','develop','deploy','apply','evaluate','compete')),
  title text not null default '',
  note text not null default '',
  proof_url text not null default '',
  metrics jsontext not null default '{}',       -- 如 {"real_users": 12}
  status text not null default 'submitted' check (status in ('submitted','confirmed','rejected')),
  reviewer_id text references users(id) on delete set null,
  review_note text not null default '',
  reviewed_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_milestones_user on lifecycle_milestones(user_id, stage);
create index if not exists idx_milestones_status on lifecycle_milestones(status);

-- ④ 智能体作品库：每一行是一个作品的一个版本（同一作品名 + 项目归为一组）；只能新增版本，不能改旧版本
create table if not exists agent_works (
  id text primary key default (lower(hex(randomblob(8)))),
  user_id text not null references users(id) on delete cascade,
  project_id text references projects(id) on delete set null,
  title text not null,
  version text not null default 'V0.1',
  url text not null default '',
  stage text not null default 'develop' check (stage in ('design','develop','deployed','in_use')),
  note text not null default '',
  screenshot text not null default '',          -- 可选：一张截图（data URL，限 1MB 以内）
  status text not null default 'submitted' check (status in ('submitted','confirmed','rejected')),
  reviewer_id text references users(id) on delete set null,
  review_note text not null default '',
  reviewed_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_works_user on agent_works(user_id, created_at);
create index if not exists idx_works_project on agent_works(project_id, title, created_at);
create index if not exists idx_works_status on agent_works(status);

-- ⑤ 参赛与获奖：报名（entry）与获奖（award），教师审核后才计入档案与荣誉馆
create table if not exists awards (
  id text primary key default (lower(hex(randomblob(8)))),
  user_id text not null references users(id) on delete cascade,
  project_id text references projects(id) on delete set null,
  kind text not null default 'award' check (kind in ('entry','award')),
  contest text not null,
  level text not null default 'school' check (level in ('school','city','province','national','other')),
  rank text not null default '',
  award_date text not null default '',          -- YYYY-MM-DD
  proof text not null default '',               -- 证书图片（data URL，限 1MB 以内）或公示链接
  note text not null default '',
  status text not null default 'submitted' check (status in ('submitted','confirmed','rejected')),
  reviewer_id text references users(id) on delete set null,
  review_note text not null default '',
  reviewed_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_awards_user on awards(user_id);
create index if not exists idx_awards_status on awards(status);
