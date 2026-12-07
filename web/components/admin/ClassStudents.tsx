"use client";
import { useEffect, useState } from "react";
import RegroupBar from "@/components/teacher/RegroupBar";

// 班级学生名单：按班级查看、手动添加、删除（无记录直接删，有记录则移出班级并停用）、恢复；同名学生对比登录与学习痕迹。
type S = {
  id: string; account: string; student_no: string | null; name: string | null; class: string | null;
  disabled: boolean; last_login_at: string | null; created_at: string; records: number; last_active: string | null; dup: boolean;
};
type T = { id: string; account: string; name: string | null; role: string; classes: string[] };
type Data = { classes: string[]; class: string; students: S[]; duplicates: { name: string; items: S[] }[]; removed: S[]; teachers: T[] | null };

const fmt = (t: string | null) => {
  if (!t) return "—";
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return t;
  return d.toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
};

export default function ClassStudents() {
  const [d, setD] = useState<Data | null>(null);
  const [klass, setKlass] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ student_no: "", name: "", password: "" });
  const [pickT, setPickT] = useState("");

  async function load(k = klass) {
    const res = await fetch("/api/admin/class-students" + (k ? "?class=" + encodeURIComponent(k) : ""), { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg("✗ " + (j.error || res.status)); return; }
    setD(j as Data);
    setKlass((j as Data).class);
  }
  useEffect(() => { load(""); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function post(body: Record<string, unknown>) {
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/admin/class-students", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg("✗ " + (j.error || res.status)); return null; }
      return j;
    } catch { setMsg("✗ 网络错误"); return null; } finally { setBusy(false); }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const j = await post({ op: "add", class: klass, ...form });
    if (!j) return;
    setMsg(`✓ 已添加 ${form.name}（${form.student_no}），初始密码：${j.password}  —— 请转告学生，登录后自行修改`);
    setForm({ student_no: "", name: "", password: "" });
    load();
  }
  async function del(s: S) {
    const tip = !s.last_login_at && s.records === 0
      ? `「${s.name}」（${s.account}）从未登录、也没有学习记录，将彻底删除该账号。确定？`
      : `「${s.name}」（${s.account}）有登录或学习记录（${s.records} 条），将移出班级并停用账号，学习记录保留，之后可在“已停用”里恢复。确定？`;
    if (!window.confirm(tip)) return;
    const j = await post({ op: "delete", user_id: s.id });
    if (!j) return;
    setMsg(j.mode === "deleted" ? `✓ 已删除 ${s.account}` : `✓ 已把 ${s.account} 移出班级并停用（保留 ${j.records} 条学习记录）`);
    load();
  }
  async function link(op: "link" | "unlink", t: T, k: string) {
    if (!t || !k) return;
    if (op === "unlink" && !window.confirm(`解除「${k}」与教师账号 ${t.account} 的关联？该教师登录后将看不到这个班。`)) return;
    const j = await post({ op, user_id: t.id, class: k });
    if (!j) return;
    setMsg(op === "link" ? `✓ 已把「${k}」关联给 ${t.account}，该教师重新进入教师端即可看到这个班的学生和小组` : `✓ 已解除「${k}」与 ${t.account} 的关联`);
    load();
  }
  async function restore(s: S) {
    const k = window.prompt(`把「${s.name}」（${s.account}）恢复到哪个班级？`, klass);
    if (!k) return;
    const j = await post({ op: "restore", user_id: s.id, class: k.trim() });
    if (!j) return;
    setMsg(`✓ 已恢复 ${s.account} 到 ${k}`);
    load(k.trim());
  }

  const th: React.CSSProperties = { textAlign: "left", padding: "9px 10px", fontSize: 13.5, color: "var(--mut)", fontWeight: 600, borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" };
  const td: React.CSSProperties = { padding: "9px 10px", fontSize: 14.5, borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" };
  const btn: React.CSSProperties = { padding: "5px 12px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", fontSize: 13.5, cursor: "pointer", fontFamily: "inherit" };
  const inp: React.CSSProperties = { padding: "8px 12px", borderRadius: 10, border: "1px solid var(--line)", background: "var(--card2)", color: "var(--ink)", fontSize: 14.5, outline: "none", fontFamily: "inherit" };
  const box: React.CSSProperties = { border: "1px solid var(--line)", borderRadius: 16, background: "var(--card2)", padding: 6, overflowX: "auto" };
  const red = `color-mix(in srgb, #B91C1C, #fff var(--lift, 0%))`;
  const tag = (bg: string, fg: string): React.CSSProperties => ({ display: "inline-block", marginLeft: 6, padding: "1px 8px", borderRadius: 999, fontSize: 12, fontWeight: 700, background: bg, color: fg });

  if (!d) return <div style={{ padding: 20, color: "var(--mut)" }}>{msg || "加载中…"}</div>;
  const neverLogged = d.students.filter((s) => !s.last_login_at).length;

  const table = (rows: S[], mode: "class" | "dup" | "removed") => (
    <div style={box}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead><tr>
          <th style={th}>学号 / 账号</th><th style={th}>姓名</th>{mode !== "class" && <th style={th}>班级</th>}
          <th style={th}>最近登录</th><th style={th}>账号创建</th><th style={th}>学习记录</th><th style={th}>最后活动</th><th style={th}>操作</th>
        </tr></thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              <td style={td}>{s.account}{s.student_no && s.student_no !== s.account && <span style={{ color: "var(--mut)", fontSize: 13 }}>（学号 {s.student_no}）</span>}</td>
              <td style={td}>{s.name || "—"}{s.dup && mode === "class" && <span style={tag("rgba(245,158,11,.16)", "#B45309")}>疑似重复</span>}</td>
              {mode !== "class" && <td style={td}>{s.class || <span style={{ color: "var(--mut)" }}>未分班</span>}</td>}
              <td style={td}>{s.last_login_at ? fmt(s.last_login_at) : <span style={{ color: red }}>从未登录</span>}</td>
              <td style={td}>{fmt(s.created_at)}</td>
              <td style={td}>{s.records} 条</td>
              <td style={td}>{fmt(s.last_active)}</td>
              <td style={td}>
                {mode === "removed"
                  ? <button type="button" disabled={busy} onClick={() => restore(s)} style={btn}>恢复</button>
                  : <button type="button" disabled={busy} onClick={() => del(s)} style={{ ...btn, color: red }}>删除</button>}
              </td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={8} style={{ ...td, textAlign: "center", color: "var(--mut)" }}>{mode === "class" ? "这个班还没有学生" : "没有"}</td></tr>}
        </tbody>
      </table>
    </div>
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ fontSize: 14, color: "var(--mut)" }}>班级
          <select value={klass} onChange={(e) => load(e.target.value)} style={{ ...inp, marginLeft: 8, padding: "7px 10px" }}>
            {d.classes.length === 0 && <option value="">（还没有班级，请先导入名单）</option>}
            {d.classes.map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>
        <span style={{ fontSize: 15, fontWeight: 800 }}>{d.students.length} 人</span>
        {neverLogged > 0 && <span style={{ fontSize: 13.5, color: "var(--mut)" }}>其中 {neverLogged} 人从未登录</span>}
        <button type="button" onClick={() => load()} style={btn}>↻ 刷新</button>
      </div>

      {msg && <div style={{ fontSize: 14, color: msg.startsWith("✓") ? "var(--cyan)" : red, userSelect: "all" }}>{msg}</div>}

      {d.teachers && klass && (() => {
        const linked = d.teachers.filter((t) => t.classes.includes(klass));
        const others = d.teachers.filter((t) => !t.classes.includes(klass));
        return (
          <div style={{ display: "grid", gap: 8, padding: 14, border: "1px solid var(--line)", borderRadius: 14, background: "var(--card2)" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <b style={{ fontSize: 14.5 }}>👩‍🏫 「{klass}」的任课教师</b>
              {linked.length === 0 && <span style={{ fontSize: 13.5, color: red }}>还没有关联教师——教师登录后看不到这个班</span>}
              {linked.map((t) => (
                <span key={t.id} style={{ display: "inline-flex", gap: 6, alignItems: "center", padding: "3px 4px 3px 10px", borderRadius: 999, border: "1px solid var(--line)", fontSize: 13.5 }}>
                  {t.account}{t.name && t.name !== t.account ? ` · ${t.name}` : ""}
                  <button type="button" disabled={busy} onClick={() => link("unlink", t, klass)} title="解除关联" style={{ ...btn, padding: "1px 8px", borderRadius: 999, color: red }}>×</button>
                </span>
              ))}
              <select value={pickT} onChange={(e) => setPickT(e.target.value)} style={{ ...inp, padding: "6px 10px" }}>
                <option value="">选择教师账号…</option>
                {others.map((t) => <option key={t.id} value={t.id}>{t.account}{t.name && t.name !== t.account ? ` · ${t.name}` : ""}{t.role === "admin" ? "（管理员）" : ""}</option>)}
              </select>
              <button type="button" disabled={busy || !pickT} onClick={() => { const t = others.find((x) => x.id === pickT); if (t) { link("link", t, klass); setPickT(""); } }} style={btn}>＋ 关联到本班</button>
            </div>
            <div style={{ fontSize: 12.5, color: "var(--mut)", lineHeight: 1.7 }}>
              教师账号只看关联给自己的班级（一个班都没关联时看全部）。用管理员导入名单时，若名单里没填“任课教师”，班级不会自动关联到教师，在这里补上即可。
              {d.teachers.filter((t) => t.role === "teacher" && t.classes.length).map((t) => (
                <div key={t.id}>{t.account} 已关联：{t.classes.map((k) => (
                  <span key={k} style={{ marginRight: 8 }}>{k}<button type="button" disabled={busy} onClick={() => link("unlink", t, k)} title="解除" style={{ marginLeft: 2, border: 0, background: "none", color: red, cursor: "pointer", fontFamily: "inherit" }}>×</button></span>
                ))}</div>
              ))}
            </div>
          </div>
        );
      })()}

      <RegroupBar klass={klass} />

      {table(d.students, "class")}

      <form onSubmit={add} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: 14, border: "1px dashed var(--line)", borderRadius: 14 }}>
        <b style={{ fontSize: 14.5 }}>＋ 添加学生到「{klass || "—"}」</b>
        <input required value={form.student_no} onChange={(e) => setForm({ ...form, student_no: e.target.value })} placeholder="学号（即登录账号）" style={{ ...inp, width: 170 }} />
        <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="姓名" style={{ ...inp, width: 120 }} />
        <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="初始密码（留空随机生成）" style={{ ...inp, width: 210 }} />
        <button type="submit" disabled={busy || !klass} style={{ ...btn, background: "linear-gradient(120deg,#0891B2,#2F5FD0)", color: "#fff", border: 0, fontWeight: 800, padding: "8px 16px" }}>添加</button>
        <span style={{ fontSize: 12.5, color: "var(--mut)" }}>学号已存在时不会重复建号，会提示已有账号在哪个班。</span>
      </form>

      <section>
        <h3 style={{ fontSize: 16, fontWeight: 900, margin: "0 0 6px" }}>🔁 疑似重复的学生（同名 {d.duplicates.length} 组）</h3>
        <p style={{ fontSize: 13.5, color: "var(--mut)", margin: "0 0 10px" }}>对比每个账号的最近登录、学习记录和最后活动时间，保留真正在用的那个，删除多余的，让班级人数与实到人数一致。</p>
        {d.duplicates.length === 0
          ? <div style={{ fontSize: 14, color: "var(--mut)" }}>没有同名学生。</div>
          : <div style={{ display: "grid", gap: 12 }}>{d.duplicates.map((g) => (
              <div key={g.name}><div style={{ fontSize: 14.5, fontWeight: 800, margin: "0 0 6px" }}>{g.name} · {g.items.length} 个账号</div>{table(g.items, "dup")}</div>
            ))}</div>}
      </section>

      {d.removed.length > 0 && (
        <section>
          <h3 style={{ fontSize: 16, fontWeight: 900, margin: "0 0 6px" }}>已停用（{d.removed.length}）</h3>
          <p style={{ fontSize: 13.5, color: "var(--mut)", margin: "0 0 10px" }}>这些账号有学习记录，删除时只移出了班级并停用登录，记录都在；点“恢复”可放回班级。</p>
          {table(d.removed, "removed")}
        </section>
      )}
    </div>
  );
}
