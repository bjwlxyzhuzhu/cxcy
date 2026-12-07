import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { sqlite, tx } from "@/lib/db";
import { createUser, findUserIdByAccount, setPassword } from "@/lib/auth";
import { classScope, scopeClassOptions } from "@/lib/classes";
import { makeTempPassword } from "../../../../db/password.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 班级学生名单：查看 / 手动添加 / 删除 / 恢复，以及同名学生（疑似重复账号）的登录与学习痕迹。
 * 权限：管理员看全部班级；教师只看自己认领的班级（未认领任何班级时看全部，与 lib/classes 一致）。
 * 删除规则：从未登录且没有任何学习记录的账号直接删除；否则“移出班级并停用”，学习记录保留，可恢复。
 * 不改表结构，登录信息来自 users.last_login_at，学习痕迹来自各业务表的真实记录。
 */

type Row = {
  id: string; account: string; student_no: string | null; name: string | null; class: string | null;
  disabled: number; last_login_at: string | null; created_at: string;
};

// 学习痕迹：这些表里有该生的记录即视为“用过平台”
const TRACE_TABLES = ["usage_logs", "session_answers", "evidence_events", "dialogue_turns", "agent_works", "plan_versions", "project_members", "projects"];

function traces(ids: string[]) {
  const c = sqlite();
  const out = new Map<string, { records: number; last_active: string | null }>();
  if (!ids.length) return out;
  const ph = ids.map(() => "?").join(",");
  for (const id of ids) out.set(id, { records: 0, last_active: null });
  for (const t of TRACE_TABLES) {
    const hasTime = !["project_members"].includes(t);
    let rows: { uid: string; n: number; t: string | null }[] = [];
    try {
      rows = c.prepare(`select user_id uid, count(*) n, ${hasTime ? "max(created_at)" : "null"} t from ${t} where user_id in (${ph}) group by user_id`).all(...ids) as typeof rows;
    } catch { continue; } // 某张表在旧库里不存在时跳过
    for (const r of rows) {
      const o = out.get(r.uid)!;
      o.records += Number(r.n);
      if (r.t && (!o.last_active || r.t > o.last_active)) o.last_active = r.t;
    }
  }
  return out;
}

const SELECT = `select u.id, u.account, p.student_no, p.name, p.class, u.disabled, u.last_login_at, u.created_at
  from users u join profiles p on p.id = u.id where p.role = 'student'`;

export async function GET(req: Request) {
  const me = await requireAdmin();
  if (!me) return NextResponse.json({ error: "无管理员权限" }, { status: 403 });
  const c = sqlite();
  const scope = classScope(c, me.id as string);
  const classes = scopeClassOptions(c, scope);
  const pick = new URL(req.url).searchParams.get("class") || "";
  const klass = pick && (scope.all || scope.classes.includes(pick)) ? pick : classes[0] || "";

  const students = klass ? (c.prepare(`${SELECT} and p.class = ? and u.disabled = 0 order by p.student_no, p.name`).all(klass) as Row[]) : [];

  // 同名检测范围：自己能看到的全部班级（管理员 / 未认领教师即全校）里的在用学生账号
  const scoped = scope.all
    ? (c.prepare(`${SELECT} and u.disabled = 0`).all() as Row[])
    : scope.classes.length
      ? (c.prepare(`${SELECT} and u.disabled = 0 and p.class in (${scope.classes.map(() => "?").join(",")})`).all(...scope.classes) as Row[])
      : [];
  const byName = new Map<string, Row[]>();
  for (const r of scoped) {
    const k = (r.name || "").replace(/\s+/g, "");
    if (!k || k === r.account) continue; // 没填姓名（姓名=学号）的不参与同名比对
    byName.set(k, [...(byName.get(k) || []), r]);
  }
  const groups = [...byName.entries()].filter(([, v]) => v.length > 1);
  const dupIds = new Set(groups.flatMap(([, v]) => v.map((r) => r.id)));

  // 已停用（被移出班级）的学生，供恢复；恢复时只能放回自己的班级
  const removed = c.prepare(`${SELECT} and u.disabled = 1 order by p.student_no`).all() as Row[];

  // 班级 ↔ 任课教师关联（仅管理员可见可改）：教师登录后只看关联到自己的班级
  const isAdmin = (me as { role?: string }).role === "admin";
  const teachers = isAdmin
    ? (c.prepare(`select u.id, u.account, p.name, p.role, (select group_concat(ct.class, '、') from class_teachers ct where ct.teacher_id = u.id) classes
        from users u join profiles p on p.id = u.id where p.role in ('teacher', 'admin') and u.disabled = 0 order by p.role desc, u.account`).all() as
        { id: string; account: string; name: string | null; role: string; classes: string | null }[])
        .map((t) => ({ ...t, classes: t.classes ? t.classes.split("、") : [] }))
    : null;

  const tr = traces([...new Set([...students, ...groups.flatMap(([, v]) => v), ...removed].map((r) => r.id))]);
  const view = (r: Row) => ({ ...r, disabled: !!r.disabled, ...(tr.get(r.id) || { records: 0, last_active: null }), dup: dupIds.has(r.id) });
  return NextResponse.json({
    classes, class: klass,
    students: students.map(view),
    duplicates: groups.map(([name, v]) => ({ name, items: v.map(view) })),
    removed: removed.map(view),
    teachers,
  });
}

export async function POST(req: Request) {
  const me = await requireAdmin();
  if (!me) return NextResponse.json({ error: "无管理员权限" }, { status: 403 });
  let body: { op?: string; user_id?: string; student_no?: string; name?: string; class?: string; password?: string };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const c = sqlite();
  const scope = classScope(c, me.id as string);
  const canClass = (k: string | null) => !!k && (scope.all || scope.classes.includes(k));

  try {
    // 把班级关联给某位教师 / 解除关联（只有管理员能做；不改表结构，写 class_teachers）
    if (body.op === "link" || body.op === "unlink") {
      if ((me as { role?: string }).role !== "admin") return NextResponse.json({ error: "只有管理员能调整班级的任课教师" }, { status: 403 });
      const tid = String(body.user_id || "");
      const klass = String(body.class || "").trim().slice(0, 64);
      if (!tid || !klass) return NextResponse.json({ error: "请选择教师和班级" }, { status: 400 });
      const ok = c.prepare("select 1 from profiles where id = ? and role in ('teacher', 'admin')").get(tid);
      if (!ok) return NextResponse.json({ error: "这个账号不是教师" }, { status: 400 });
      if (body.op === "link") c.prepare("insert or ignore into class_teachers (class, teacher_id) values (?, ?)").run(klass, tid);
      else c.prepare("delete from class_teachers where class = ? and teacher_id = ?").run(klass, tid);
      return NextResponse.json({ ok: true });
    }

    if (body.op === "add") {
      const no = String(body.student_no || "").trim().slice(0, 32);
      const name = String(body.name || "").trim().slice(0, 32);
      const klass = String(body.class || "").trim().slice(0, 64);
      if (!no || !name || !klass) return NextResponse.json({ error: "学号、姓名、班级都要填" }, { status: 400 });
      if (!canClass(klass)) return NextResponse.json({ error: "只能往自己的班级里添加学生" }, { status: 403 });
      const exist = findUserIdByAccount(no);
      if (exist) {
        const r = c.prepare("select p.name, p.class, p.role, u.disabled from users u join profiles p on p.id = u.id where u.id = ?").get(exist) as { name: string; class: string | null; role: string; disabled: number };
        return NextResponse.json({ error: `学号 ${no} 已有账号（${r.name || "—"} · ${r.class || "未分班"}${r.disabled ? " · 已停用，可在下方恢复" : ""}），没有重复创建` }, { status: 409 });
      }
      const pwd = String(body.password || "").trim() || makeTempPassword();
      if (pwd.length < 6) return NextResponse.json({ error: "初始密码至少 6 位" }, { status: 400 });
      const id = createUser({ account: no, password: pwd, name, student_no: no, role: "student", class: klass });
      c.prepare("insert into rosters (class, student_no, name) values (?, ?, ?) on conflict (class, student_no) do update set name = excluded.name").run(klass, no, name);
      return NextResponse.json({ ok: true, id, password: pwd });
    }

    const uid = String(body.user_id || "");
    const t = c.prepare("select u.id, u.account, u.last_login_at, u.disabled, p.class, p.role, p.student_no from users u join profiles p on p.id = u.id where u.id = ?").get(uid) as
      { id: string; account: string; last_login_at: string | null; disabled: number; class: string | null; role: string; student_no: string | null } | undefined;
    if (!t) return NextResponse.json({ error: "账号不存在" }, { status: 404 });
    if (t.role !== "student") return NextResponse.json({ error: "这里只能管理学生账号" }, { status: 400 });
    if (uid === me.id) return NextResponse.json({ error: "不能操作自己的账号" }, { status: 400 });

    if (body.op === "delete") {
      if (!canClass(t.class)) return NextResponse.json({ error: "只能删除自己班级的学生" }, { status: 403 });
      const records = traces([uid]).get(uid)!.records;
      if (!t.last_login_at && records === 0) {
        tx((x) => {
          x.prepare("delete from rosters where student_no = ?").run(t.student_no || t.account);
          x.prepare("delete from users where id = ?").run(uid); // profiles 等随外键级联删除
        });
        return NextResponse.json({ ok: true, mode: "deleted" });
      }
      tx((x) => {
        x.prepare("update users set disabled = 1, session_version = session_version + 1 where id = ?").run(uid);
        x.prepare("update profiles set class = null where id = ?").run(uid);
        if (t.class) x.prepare("delete from rosters where class = ? and student_no = ?").run(t.class, t.student_no || t.account);
      });
      return NextResponse.json({ ok: true, mode: "disabled", records });
    }

    if (body.op === "restore") {
      const klass = String(body.class || "").trim();
      if (!canClass(klass)) return NextResponse.json({ error: "请选择要恢复到的班级" }, { status: 400 });
      const pwd = String(body.password || "").trim();
      tx((x) => {
        x.prepare("update users set disabled = 0 where id = ?").run(uid);
        x.prepare("update profiles set class = ? where id = ?").run(klass, uid);
        x.prepare("insert into rosters (class, student_no, name) select ?, coalesce(student_no, ?), name from profiles where id = ? on conflict (class, student_no) do nothing").run(klass, t.account, uid);
      });
      if (pwd) setPassword(uid, pwd);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "未知操作" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "操作失败" }, { status: 500 });
  }
}
