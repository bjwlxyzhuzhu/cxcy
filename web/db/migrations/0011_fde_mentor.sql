-- 0011 FDE 真实项目任务书、产业导师点评链接、外部评价（导师 / 教师）
-- 课程模式：“本体驱动 · FDE 真实项目 · 师生机协同”。每个团队项目对应一份来自真实需求方的任务书（客户、场景、需求、验收标准），
-- 交付评审时由产业导师或教师对照验收标准给出评价。导师经腾讯会议远程参与，通过免登录链接在平台留下点评，作为第三方评价存证。

-- ① FDE 项目任务书：一个项目一份；验收由教师或导师完成
create table if not exists fde_briefs (
  project_id text primary key references projects(id) on delete cascade,
  client text not null default '',           -- 需求方（单位类型即可，如“本地钛材加工企业”，界面不写真实单位名）
  scene text not null default '',            -- 业务场景
  need text not null default '',             -- 要解决的问题
  acceptance jsontext not null default '[]', -- 验收标准（字符串数组）
  proof text not null default '',            -- 需求方证明（盖章文件照片或链接，仅后台审核可见）
  status text not null default 'draft' check (status in ('draft','delivered','accepted','revise')),
  review_note text not null default '',      -- 验收意见
  reviewed_by text not null default '',      -- 验收人显示名（如“产业导师 A”“任课教师”）
  reviewed_at text,
  updated_by text references users(id) on delete set null,
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ② 产业导师点评链接：教师生成，导师免登录打开；可设有效期、可随时停用
create table if not exists mentor_links (
  id text primary key default (lower(hex(randomblob(8)))),
  token text not null unique,                -- 随机口令（URL 中携带）
  teacher_id text not null references users(id) on delete cascade,
  class text not null default '',            -- 导师只看这个班级的项目
  session_no integer not null default 20,
  alias text not null default '产业导师',     -- 屏幕与记录中显示的称呼（录课匿名）
  org text not null default '',              -- 导师单位（仅教师后台可见，用作第三方佐证）
  expires_at text not null,
  disabled integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- ③ 外部评价：产业导师（经链接）与教师对某个项目的评价，进入多元评价汇总
create table if not exists external_reviews (
  id text primary key default (lower(hex(randomblob(8)))),
  project_id text not null references projects(id) on delete cascade,
  session_no integer,
  kind text not null check (kind in ('mentor','teacher')),
  link_id text references mentor_links(id) on delete set null, -- 导师点评来自哪个链接
  author_id text references users(id) on delete set null,      -- 教师本人或代录的教师
  alias text not null default '',            -- 显示名
  strengths text not null default '',        -- 亮点
  issues text not null default '',           -- 关键问题
  suggestion text not null default '',       -- 改进建议
  acceptance text not null default 'none' check (acceptance in ('none','pass','revise')), -- 对照任务书的验收意见
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_external_project on external_reviews(project_id, created_at);
