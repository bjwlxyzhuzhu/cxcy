-- 0010 作品试用点评与贡献值
-- 同学试用别人的智能体作品后发表点评；点评者与被点评的作品团队都获得“贡献值”。
-- 贡献值是课堂互动激励，与 AI 使用积分（profiles.credits）、课程成绩分开记录；每一笔都留在流水里，可追溯。

-- ① 作品点评：一人对同一个作品版本只能点评一次（可修改）；教师可隐藏不当点评
create table if not exists work_reviews (
  id text primary key default (lower(hex(randomblob(8)))),
  work_id text not null references agent_works(id) on delete cascade,   -- 被点评的作品版本
  project_id text references projects(id) on delete set null,           -- 作品所属团队项目
  reviewer_id text not null references users(id) on delete cascade,
  session_no integer,                                                    -- 课堂互评时的课次（如第 20 次），课外点评为空
  tried integer not null default 0,                                      -- 是否亲手试用过
  rating integer check (rating between 1 and 5),                         -- 有用程度 1–5
  basis text not null default '',                                        -- 问题类型（用户证据不足、数据来源不明……）
  question text not null default '',                                     -- 提出的问题 / 建议
  highlight text not null default '',                                    -- 最打动我的一点
  verdict text not null default 'none' check (verdict in ('none','adopted')), -- 作品团队标记“有用并采纳”
  reply text not null default '',                                        -- 作品团队的回应（改了什么、依据）
  hidden integer not null default 0,                                     -- 教师隐藏
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique (work_id, reviewer_id)
);
create index if not exists idx_reviews_project on work_reviews(project_id, created_at);
create index if not exists idx_reviews_reviewer on work_reviews(reviewer_id, created_at);

-- ② 贡献值流水：每一笔加分都有原因与来源；同一来源同一原因只记一次（防重复刷分）
create table if not exists point_ledger (
  id integer primary key autoincrement,
  user_id text not null references users(id) on delete cascade,
  delta integer not null,
  reason text not null,              -- review_given / review_received / review_adopted / reply_given / revoked
  ref_id text not null default '',   -- 关联的点评 id
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique (user_id, reason, ref_id)
);
create index if not exists idx_points_user on point_ledger(user_id, created_at);
