import "server-only";
import {
  defineAction, ActionError, requireMember, requireMemberOrTeacher, objectType, getObject, cleanFields, cleanSource,
  parseJson, str, type Ctx,
} from "../engine";
import { LINK_BY_KEY, SOURCE_KINDS, TYPE_BY_KEY } from "../schema";
import { backfillProject } from "@/lib/backfill";

// ───────────────────────── 项目 ─────────────────────────

// 组号：每班 8 组（2026-12-03）。同一班级里组号不能重复；班级取组长（负责人）的班级。
const MAX_GROUP = 8;
const MAX_MEMBERS = 6; // 每组 6 人：三张双人长条桌拼成三角形
const classOf = (ctx: Ctx, userId: string) => ((ctx.c.prepare("select class from profiles where id = ?").get(userId) as { class?: string | null } | undefined)?.class || "");
function checkGroup(ctx: Ctx, groupNo: number | null, ownerId: string, exceptProject = "") {
  if (groupNo == null) return;
  if (!(groupNo >= 1 && groupNo <= MAX_GROUP)) throw new ActionError(400, `组号只能是 1–${MAX_GROUP}`);
  const klass = classOf(ctx, ownerId);
  const clash = ctx.c.prepare(
    `select p.name from projects p join project_members m on m.project_id = p.id and m.role = 'owner' left join profiles f on f.id = m.user_id
     where p.group_no = ? and p.id <> ? and coalesce(f.class, '') = ? limit 1`
  ).get(groupNo, exceptProject, klass) as { name: string } | undefined;
  if (clash) throw new ActionError(409, `第 ${groupNo} 组已经被「${clash.name}」占用，请换一个组号`);
}
// 已经在某个组里：参加了有组号的项目，或者是别人项目的组员（2026-12-07：学生自己选组、选身份）
const myGroup = (ctx: Ctx, userId: string, exceptProject = "") =>
  ctx.c.prepare(
    `select p.id, p.name, p.group_no, m.role from project_members m join projects p on p.id = m.project_id
     where m.user_id = ? and p.id <> ? and (p.group_no is not null or m.role = 'member') limit 1`
  ).get(userId, exceptProject) as { id: string; name: string; group_no: number | null; role: string } | undefined;
const inGroupMsg = (g: { name: string; group_no: number | null; role: string }) =>
  `你已经在${g.group_no ? `第 ${g.group_no} 组` : ""}「${g.name}」里当${g.role === "owner" ? "组长" : "组员"}了，先在“我的小组”里退出，再换组`;
const groupOf = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : null; };
const ownerOnly = (ctx: Ctx, projectId: string) => {
  const r = ctx.c.prepare("select role from project_members where project_id = ? and user_id = ?").get(projectId, ctx.actor.userId) as { role?: string } | undefined;
  if (r?.role !== "owner" && !ctx.isTeacher) throw new ActionError(403, "只有组长（项目负责人）或教师可以这样做");
};
const ownerIdOf = (ctx: Ctx, projectId: string) => ((ctx.c.prepare("select user_id from project_members where project_id = ? and role = 'owner' limit 1").get(projectId) as { user_id?: string } | undefined)?.user_id || ctx.actor.userId);

defineAction({
  key: "project.create", label: "新建项目（当组长）", humanOnly: true,
  parse: (r) => ({ name: str(r.name, 120) || "我的项目", group_no: groupOf(r.group_no), scenario: str(r.scenario, 400) }),
  run: (ctx, p) => {
    if (p.group_no != null) { const g = myGroup(ctx, ctx.actor.userId); if (g) throw new ActionError(409, inGroupMsg(g)); }
    checkGroup(ctx, p.group_no, ctx.actor.userId);
    const row = ctx.c.prepare("insert into projects (user_id, name, group_no, scenario) values (?, ?, ?, nullif(?, '')) returning id").get(ctx.actor.userId, p.name, p.group_no, p.scenario) as { id: string };
    ctx.c.prepare("insert into project_members (project_id, user_id, role) values (?, ?, 'owner')").run(row.id, ctx.actor.userId);
    ctx.scope.projectId = row.id;
    // 录入了项目说明：补录前 19 次课“线下已完成”
    const backfilled = backfillProject(ctx.c, row.id);
    return { id: row.id, backfilled };
  },
});

defineAction({
  key: "project.update", label: "修改题目 / 组号", humanOnly: true,
  parse: (r) => ({ project_id: str(r.project_id, 64), name: str(r.name, 120), group_no: groupOf(r.group_no), scenario: r.scenario === undefined ? null : str(r.scenario, 400) }),
  run: (ctx, p) => {
    ctx.scope.projectId = p.project_id;
    ownerOnly(ctx, p.project_id);
    if (p.group_no != null && !ctx.isTeacher) { const g = myGroup(ctx, ctx.actor.userId, p.project_id); if (g) throw new ActionError(409, inGroupMsg(g)); }
    checkGroup(ctx, p.group_no, ownerIdOf(ctx, p.project_id), p.project_id);
    ctx.c.prepare("update projects set name = coalesce(nullif(?, ''), name), group_no = ?, updated_at = ? where id = ?").run(p.name, p.group_no, ctx.now, p.project_id);
    if (p.scenario !== null) ctx.c.prepare("update projects set scenario = nullif(?, '') where id = ?").run(p.scenario, p.project_id);
    const backfilled = backfillProject(ctx.c, p.project_id);
    return { ok: true, backfilled };
  },
});

// 组员自己填分工（组长固定为“组长”）：只能改自己的，用来区分每个人的贡献，不计分
defineAction({
  key: "project.set_duty", label: "填写我的分工", humanOnly: true,
  parse: (r) => ({ project_id: str(r.project_id, 64), duty: str(r.duty, 16) }),
  run: (ctx, p) => {
    ctx.scope.projectId = p.project_id;
    const r = ctx.c.prepare("select role from project_members where project_id = ? and user_id = ?").get(p.project_id, ctx.actor.userId) as { role?: string } | undefined;
    if (!r) throw new ActionError(403, "你不在这个小组里");
    if (r.role === "owner") throw new ActionError(400, "组长的身份固定为“组长”");
    ctx.c.prepare("update project_members set duty = nullif(?, '') where project_id = ? and user_id = ?").run(p.duty, p.project_id, ctx.actor.userId);
    return { ok: true };
  },
});

// 学生自己选组、身份选“组员”：加入本班第 N 组（这一组必须已经有组长），可以顺手填分工
defineAction({
  key: "project.join", label: "以组员身份加入小组", humanOnly: true,
  parse: (r) => ({ group_no: groupOf(r.group_no), duty: str(r.duty, 16) }),
  run: (ctx, p) => {
    if (!p.group_no || p.group_no > MAX_GROUP) throw new ActionError(400, `请选择 1–${MAX_GROUP} 组`);
    const g = myGroup(ctx, ctx.actor.userId);
    if (g) throw new ActionError(409, inGroupMsg(g));
    const klass = classOf(ctx, ctx.actor.userId);
    const proj = ctx.c.prepare(
      `select p.id, p.name from projects p join project_members m on m.project_id = p.id and m.role = 'owner' left join profiles f on f.id = m.user_id
       where p.group_no = ? and coalesce(f.class, '') = ? limit 1`
    ).get(p.group_no, klass) as { id: string; name: string } | undefined;
    if (!proj) throw new ActionError(404, `第 ${p.group_no} 组还没有组长。请等组长先选这一组，或者你来当组长`);
    ctx.scope.projectId = proj.id;
    const n = (ctx.c.prepare("select count(*) n from project_members where project_id = ?").get(proj.id) as { n: number }).n;
    if (n >= MAX_MEMBERS) throw new ActionError(409, `第 ${p.group_no} 组已满 ${MAX_MEMBERS} 人，请换一组`);
    ctx.c.prepare("insert or ignore into project_members (project_id, user_id, role, duty) values (?, ?, 'member', nullif(?, ''))").run(proj.id, ctx.actor.userId, p.duty);
    const backfilled = backfillProject(ctx.c, proj.id, ctx.actor.userId);
    return { id: proj.id, name: proj.name, backfilled };
  },
});

// 退出小组：组员直接退出；组长只有在组里没有其他人时才能退出（项目和资料保留，只是让出组号）
defineAction({
  key: "project.leave", label: "退出小组", humanOnly: true,
  parse: (r) => ({ project_id: str(r.project_id, 64) }),
  run: (ctx, p) => {
    ctx.scope.projectId = p.project_id;
    const r = ctx.c.prepare("select role from project_members where project_id = ? and user_id = ?").get(p.project_id, ctx.actor.userId) as { role?: string } | undefined;
    if (!r) throw new ActionError(403, "你不在这个小组里");
    if (r.role === "member") {
      ctx.c.prepare("delete from project_members where project_id = ? and user_id = ? and role = 'member'").run(p.project_id, ctx.actor.userId);
      return { ok: true, left: "member" };
    }
    const n = (ctx.c.prepare("select count(*) n from project_members where project_id = ? and role = 'member'").get(p.project_id) as { n: number }).n;
    if (n > 0) throw new ActionError(409, `组里还有 ${n} 位组员，组长不能退出；请先请组员退出，或请老师处理`);
    ctx.c.prepare("update projects set group_no = null, updated_at = ? where id = ?").run(ctx.now, p.project_id);
    return { ok: true, left: "owner" };
  },
});

defineAction({
  key: "project.add_member", label: "加入项目成员", humanOnly: true,
  parse: (r) => ({ project_id: str(r.project_id, 64), account: str(r.account, 64) }),
  run: (ctx, p) => {
    ctx.scope.projectId = p.project_id;
    ownerOnly(ctx, p.project_id);
    const u = ctx.c.prepare("select id from users where account = ?").get(p.account) as { id: string } | undefined;
    if (!u) throw new ActionError(404, "找不到这个学号");
    const other = ctx.c.prepare("select p.name, p.group_no from project_members m join projects p on p.id = m.project_id where m.user_id = ? and m.project_id <> ? limit 1").get(u.id, p.project_id) as { name: string; group_no: number | null } | undefined;
    if (other) throw new ActionError(409, `学号 ${p.account} 已经在${other.group_no ? `第 ${other.group_no} 组` : ""}「${other.name}」里`);
    const n = (ctx.c.prepare("select count(*) n from project_members where project_id = ?").get(p.project_id) as { n: number }).n;
    if (n >= MAX_MEMBERS) throw new ActionError(409, `每组最多 ${MAX_MEMBERS} 人（三张双人长条桌），本组已满`);
    ctx.c.prepare("insert or ignore into project_members (project_id, user_id, role) values (?, ?, 'member')").run(p.project_id, u.id);
    const backfilled = backfillProject(ctx.c, p.project_id, u.id);
    return { ok: true, backfilled };
  },
});

defineAction({
  key: "project.remove_member", label: "移出项目成员", humanOnly: true,
  parse: (r) => ({ project_id: str(r.project_id, 64), account: str(r.account, 64) }),
  run: (ctx, p) => {
    ctx.scope.projectId = p.project_id;
    ownerOnly(ctx, p.project_id);
    const u = ctx.c.prepare("select id from users where account = ?").get(p.account) as { id: string } | undefined;
    if (!u) throw new ActionError(404, "找不到这个学号");
    ctx.c.prepare("delete from project_members where project_id = ? and user_id = ? and role = 'member'").run(p.project_id, u.id);
    return { ok: true };
  },
});

// ───────────────────────── 对象：草稿 → 认证 → 教师确认 ─────────────────────────

type ObjRef = { type: string; id: string };
const ref = (r: Record<string, unknown>): ObjRef => ({ type: str(r.type, 40), id: str(r.id, 64) });

function loadOwned(ctx: Ctx, p: ObjRef, teacherOk = false) {
  const t = objectType(p.type);
  if (!t.certifiable) throw new ActionError(400, `${t.label}不走认证流程`);
  const row = getObject(ctx.c, p.type, p.id);
  if (!row) throw new ActionError(404, `${t.label}不存在`);
  if (teacherOk) requireMemberOrTeacher(ctx, String(row.project_id));
  else requireMember(ctx, String(row.project_id));
  ctx.scope.targetType = p.type;
  ctx.scope.targetId = p.id;
  return { t, row };
}

defineAction({
  key: "object.create", label: "新建对象（草稿）",
  parse: (r) => {
    const t = objectType(str(r.type, 40));
    if (!t.certifiable) throw new ActionError(400, `${t.label}不能用通用方式创建`);
    return { t, project_id: str(r.project_id, 64), fields: cleanFields(t, r.fields), source: cleanSource(r.source) };
  },
  run: (ctx, p) => {
    requireMember(ctx, p.project_id);
    const origin = ctx.actor.kind === "human" ? "human" : "ai";
    // 产品任务书等：学生本人提交即视为已认证
    const auto = !!p.t.certifyOnSubmit && origin === "human";
    const status = auto ? "certified" : "draft";
    const cols = ["project_id", "status", "origin", "source", "created_by", ...(auto ? ["certified_by", "certified_at"] : []), ...Object.keys(p.fields)];
    const vals = [p.project_id, status, origin, JSON.stringify(p.source || (origin === "ai" ? { kind: "ai" } : {})), ctx.actor.userId, ...(auto ? [ctx.actor.userId, ctx.now] : []), ...Object.values(p.fields)];
    if (p.t.key === "product_version" && !p.fields.label) throw new ActionError(400, "请填写版本号，如 V0.1");
    let row: { id: string };
    try {
      row = ctx.c.prepare(`insert into ${p.t.table} (${cols.map((x) => `"${x}"`).join(", ")}) values (${cols.map(() => "?").join(", ")}) returning id`).get(...vals) as { id: string };
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new ActionError(409, p.t.key === "glossary_term" ? "本队术语表里已有这个术语" : p.t.key === "product_version" ? "版本号已存在" : "内容重复");
      throw e;
    }
    ctx.scope.targetType = p.t.key;
    ctx.scope.targetId = row.id;
    return { id: row.id, status, origin };
  },
});

defineAction({
  key: "object.update", label: "修改对象",
  parse: (r) => {
    const o = ref(r);
    return { ...o, fields: cleanFields(objectType(o.type), r.fields), source: r.source === undefined ? undefined : cleanSource(r.source) };
  },
  run: (ctx, p) => {
    const { t, row } = loadOwned(ctx, p);
    const changed = Object.entries(p.fields).filter(([k, v]) => row[k] !== v);
    const sets: string[] = [], vals: unknown[] = [];
    for (const [k, v] of changed) { sets.push(`"${k}" = ?`); vals.push(v); }
    if (p.source !== undefined) { sets.push("source = ?"); vals.push(JSON.stringify(p.source || {})); }
    // 已认证 / 已确认 / 已驳回的内容一旦改动，退回草稿，需要重新认证
    // 例外：产品任务书由学生本人提交（修改）即视为重新认证，教师确认需重新做
    let status = String(row.status);
    const touched = changed.length > 0 || p.source !== undefined;
    if (touched && t.certifyOnSubmit && ctx.actor.kind === "human") {
      status = "certified";
      sets.push("status = 'certified'", "certified_by = ?", "certified_at = ?", "confirmed_by = null", "confirmed_at = null");
      vals.push(ctx.actor.userId, ctx.now);
    } else if (touched && status !== "draft") {
      status = "draft";
      sets.push("status = 'draft'", "certified_by = null", "certified_at = null", "confirmed_by = null", "confirmed_at = null");
    }
    if (!sets.length) return { id: p.id, status, changed: 0 };
    try {
      ctx.c.prepare(`update ${t.table} set ${sets.join(", ")} where id = ?`).run(...vals, p.id);
    } catch (e) {
      if (/UNIQUE/.test((e as Error).message)) throw new ActionError(409, t.key === "glossary_term" ? "本队术语表里已有这个术语" : "内容重复");
      throw e;
    }
    return { id: p.id, status, changed: changed.length };
  },
});

defineAction({
  key: "object.certify", label: "认证对象", humanOnly: true,
  parse: (r) => ({ ...ref(r), source: r.source === undefined ? undefined : cleanSource(r.source) }),
  run: (ctx, p) => {
    const { t, row } = loadOwned(ctx, p);
    if (row.status !== "draft") throw new ActionError(409, `只有草稿可以认证（当前：${row.status}）`);
    let source = parseJson<Record<string, string>>(row.source, {});
    // AI 给出的原话在资料中查不到（已被清空）：必须由人补上原话或记录才能认证，查无此事请驳回
    if (t.key === "evidence" && (source as Record<string, unknown>).quote_removed && !String(row.quote || "").trim())
      throw new ActionError(400, "AI 给出的原话在资料中找不到。请对照原文补上原话或记录后再认证；查无此事请驳回");
    if (p.source) {
      source = p.source;
      ctx.c.prepare(`update ${t.table} set source = ? where id = ?`).run(JSON.stringify(source), p.id);
    }
    // AI 起草的内容不是证据：证据必须挂真实来源
    if (t.requireSourceToCertify) {
      if (!SOURCE_KINDS.some((k) => k.value === source.kind)) throw new ActionError(400, "请注明证据的真实来源类型（访谈、问卷、实测等），AI 生成的内容不能作为证据");
      if ((source.ref || "").length + (source.note || "").length < 4) throw new ActionError(400, "请写明来源出处（访谈对象类型与日期、问卷名称、记录位置等）");
      if (!String(row.content || "").trim()) throw new ActionError(400, "证据摘要不能为空");
    }
    // 决策必须挂已认证的证据或测试报告
    if (t.key === "decision") {
      const n = ctx.c.prepare(
        `select count(*) n from onto_links l
         left join evidence_items e on l.dst_type = 'evidence' and e.id = l.dst_id
         left join test_reports r on l.dst_type = 'test_report' and r.id = l.dst_id
         where l.link_type = 'cites' and l.src_type = 'decision' and l.src_id = ?
           and (e.status in ('certified','confirmed') or r.status in ('certified','confirmed'))`
      ).get(p.id) as { n: number };
      if (!Number(n.n)) throw new ActionError(400, "决策必须依据至少一条已认证的证据或测试报告");
    }
    // 发布新版本：第一个版本可直接发布；之后的版本必须源于至少一条已认证的决策
    if (t.key === "product_version") {
      const prior = ctx.c.prepare(
        "select count(*) n from product_versions where project_id = ? and status in ('certified','confirmed') and id <> ?"
      ).get(row.project_id, p.id) as { n: number };
      if (Number(prior.n) > 0) {
        const d = ctx.c.prepare(
          `select count(*) n from onto_links l join decisions d on d.id = l.dst_id
           where l.link_type = 'results_from' and l.src_type = 'product_version' and l.src_id = ? and d.status in ('certified','confirmed')`
        ).get(p.id) as { n: number };
        if (!Number(d.n)) throw new ActionError(400, "新版本必须源于至少一条已认证的迭代决策（保留 / 修改 / 放弃）");
      }
    }
    if (t.key === "glossary_term" && !String(row.definition || "").trim()) throw new ActionError(400, "请先写清这个术语的定义（口径），再认证");
    ctx.c.prepare(`update ${t.table} set status = 'certified', certified_by = ?, certified_at = ? where id = ?`).run(ctx.actor.userId, ctx.now, p.id);
    // 术语：对齐并认证后，清空之前发现的口径冲突
    if (t.key === "glossary_term") ctx.c.prepare("update glossary_terms set conflicts = '[]' where id = ?").run(p.id);
    return { id: p.id, status: "certified" };
  },
});

defineAction({
  key: "object.confirm", label: "教师确认", humanOnly: true,
  parse: ref,
  run: (ctx, p) => {
    if (!ctx.isTeacher) throw new ActionError(403, "只有教师可以确认");
    const { t, row } = loadOwned(ctx, p, true);
    if (row.status !== "certified") throw new ActionError(409, "只有学生已认证的内容可以确认");
    ctx.c.prepare(`update ${t.table} set status = 'confirmed', confirmed_by = ?, confirmed_at = ? where id = ?`).run(ctx.actor.userId, ctx.now, p.id);
    return { id: p.id, status: "confirmed" };
  },
});

defineAction({
  key: "object.reject", label: "驳回对象", humanOnly: true,
  parse: (r) => ({ ...ref(r), reason: str(r.reason, 300) }),
  run: (ctx, p) => {
    const { t, row } = loadOwned(ctx, p, true);
    if (!["draft", "certified"].includes(String(row.status))) throw new ActionError(409, "该状态不能驳回");
    if (row.status === "certified" && !ctx.isTeacher) throw new ActionError(403, "已认证的内容只能由教师驳回；学生请直接修改");
    ctx.c.prepare(`update ${t.table} set status = 'rejected' where id = ?`).run(p.id);
    return { id: p.id, status: "rejected" };
  },
});

// ───────────────────────── 关系 ─────────────────────────

/** 取对象所属项目；分身没有项目，返回作者以便另行校验 */
function projectOf(ctx: Ctx, type: string, id: string): { projectId: string | null; ownerId?: string } {
  if (type === "persona") {
    const r = ctx.c.prepare("select owner_id from personas where id = ?").get(id) as { owner_id: string } | undefined;
    if (!r) throw new ActionError(404, "分身不存在");
    return { projectId: null, ownerId: r.owner_id };
  }
  const row = getObject(ctx.c, type, id);
  if (!row) throw new ActionError(404, `${TYPE_BY_KEY[type]?.label || type}不存在`);
  if (!row.project_id) throw new ActionError(400, `该${TYPE_BY_KEY[type]?.label || "对象"}不属于任何项目`);
  return { projectId: String(row.project_id) };
}

defineAction({
  key: "link.create", label: "建立关系",
  parse: (r) => {
    const def = LINK_BY_KEY[str(r.link, 40)];
    if (!def) throw new ActionError(400, "未知关系类型");
    const src = ref((r.src || {}) as Record<string, unknown>), dst = ref((r.dst || {}) as Record<string, unknown>);
    if (!def.src.includes(src.type) || !def.dst.includes(dst.type))
      throw new ActionError(400, `“${def.label}”关系不能连接 ${TYPE_BY_KEY[src.type]?.label || src.type} → ${TYPE_BY_KEY[dst.type]?.label || dst.type}`);
    return { def, src, dst };
  },
  run: (ctx, p) => {
    const a = projectOf(ctx, p.src.type, p.src.id), b = projectOf(ctx, p.dst.type, p.dst.id);
    const projectId = a.projectId || b.projectId;
    if (!projectId) throw new ActionError(400, "关系两端至少有一端属于项目");
    if (a.projectId && b.projectId && a.projectId !== b.projectId) throw new ActionError(400, "不能连接不同项目的对象");
    requireMember(ctx, projectId);
    // 分身一端：必须是本项目成员做的分身
    for (const side of [a, b]) {
      if (side.ownerId && !ctx.c.prepare("select 1 from project_members where project_id = ? and user_id = ?").get(projectId, side.ownerId))
        throw new ActionError(403, "只能关联本项目成员制作的分身");
    }
    const origin = ctx.actor.kind === "human" ? "human" : "ai";
    const r = ctx.c.prepare(
      `insert into onto_links (project_id, link_type, src_type, src_id, dst_type, dst_id, origin, created_by) values (?, ?, ?, ?, ?, ?, ?, ?)
       on conflict (link_type, src_type, src_id, dst_type, dst_id) do nothing returning id`
    ).get(projectId, p.def.key, p.src.type, p.src.id, p.dst.type, p.dst.id, origin, ctx.actor.userId) as { id: number } | undefined;
    ctx.scope.targetType = p.src.type;
    ctx.scope.targetId = p.src.id;
    return { id: r ? Number(r.id) : null, existed: !r };
  },
});

defineAction({
  key: "link.remove", label: "删除关系",
  parse: (r) => ({ id: Math.floor(Number(r.id)) }),
  run: (ctx, p) => {
    const l = ctx.c.prepare("select project_id from onto_links where id = ?").get(p.id) as { project_id: string } | undefined;
    if (!l) throw new ActionError(404, "关系不存在");
    requireMember(ctx, l.project_id);
    ctx.c.prepare("delete from onto_links where id = ?").run(p.id);
    return { ok: true };
  },
});

