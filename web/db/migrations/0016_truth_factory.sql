-- 0016 课堂游戏《真相工厂》学习记录（2026-12-29）
-- 每人每局一行。只作学习过程参考：不进五力、不计分、不影响前后测。
create table if not exists truth_factory_rounds (
  id integer primary key autoincrement,
  user_id text not null references users(id) on delete cascade,
  class text not null default '',              -- 当时所在班级
  mode text not null check (mode in ('team','solo')),
  group_no integer,                            -- 联机组号；单人局为空
  role text not null,
  case_id text not null,
  win integer not null default 0,
  asked integer not null,
  correct integer not null,
  cracked integer not null default 0,
  saved integer not null default 0,
  answers text not null default '[]',          -- [{id, c, ok, e}]，e 为四类错误编号
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_tf_rounds_class on truth_factory_rounds(class, created_at);
create index if not exists idx_tf_rounds_user on truth_factory_rounds(user_id, created_at);
