-- 0012 项目组号（2026-12-03）：每班 8 个小组（每组 6 人，3 张双人长条桌拼成三角形），
-- 学生自己当组长建项目、选组号、挑组员、自定题目。组号只用于课堂分组显示（“第 N 组 · 项目名”），不参与计分。
-- 只加列、不改旧数据；旧项目组号为空，由组长在“我的项目 → 团队与项目”里补选。
alter table projects add column group_no integer;
create index if not exists projects_group_idx on projects (group_no);
