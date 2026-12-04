-- 0013 组员分工与项目情景（2026-12-03）
-- 1) project_members.duty：组员自己填的分工（如“用户访谈”“原型”“路演”），组长固定为“组长”。
--    用来区分每个人在项目里的贡献；填好后组内显示“张*”（只露姓），不再显示学号。不参与计分。
-- 2) projects.scenario：组长组队后写的项目情景（谁、在什么场景、遇到什么问题），课堂“本体拼图”直接用它作情景卡。
-- 只加列、不改旧数据。
alter table project_members add column duty text;
alter table projects add column scenario text;
