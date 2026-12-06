"use client";
// 成长档案共用小组件：证据意识测验、图片压缩、审核状态标签
import { useState } from "react";
import { Btn, Tag, api, field } from "@/components/arena/ui";
import { C, lift } from "@/components/ui/kit";
import { EVIDENCE_TEST, REVIEW_LABEL, DIRECTIONS } from "@/lib/curriculum";

/** 把图片压成不超过 1280 像素宽的 JPEG data URL（约 1MB 以内），在浏览器本地完成 */
export async function compressImage(file: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) throw new Error("只支持 PNG / JPG / WEBP 图片");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("图片读取失败")); i.src = url; });
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const cv = document.createElement("canvas");
    cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
    const g = cv.getContext("2d");
    if (!g) throw new Error("浏览器不支持图片处理");
    g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, 0, cv.width, cv.height);
    for (const q of [0.82, 0.7, 0.55, 0.4]) {
      const d = cv.toDataURL("image/jpeg", q);
      if (d.length <= 1_400_000) return d;
    }
    throw new Error("图片太大，请先截取关键部分");
  } finally { URL.revokeObjectURL(url); }
}

export function ReviewTag({ status, note }: { status: string; note?: string }) {
  const r = REVIEW_LABEL[status] || REVIEW_LABEL.submitted;
  return <span title={note || ""}><Tag color={r.color}>{r.label}{status === "rejected" && note ? `：${note}` : ""}</Tag></span>;
}

/** 证据意识测验（前测 / 后测）：6 道单选，提交后由平台判分并锁定 */
export function EvidenceTest({ sessionNo, kind, done, onDone }: { sessionNo: number; kind: "pre" | "post"; done: { score: number } | null; onDone: () => void }) {
  const [picks, setPicks] = useState<(number | null)[]>(EVIDENCE_TEST.map(() => null));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const name = kind === "pre" ? "证据意识前测" : "证据意识后测";
  if (done) return <div style={{ fontSize: 15, color: lift("#15803D"), fontWeight: 700 }}>✓ {name}已完成：{done.score} 分</div>;
  const submit = async () => {
    if (picks.some((p) => p === null)) { setMsg("还有题目没选"); return; }
    setBusy(true); setMsg("");
    try { await api("/api/me/answer", { body: { session_no: sessionNo, item_key: kind === "pre" ? "pre_test" : "post_test", answer: picks } }); setMsg("✓ 已提交，正在计分…"); onDone(); }
    catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div>
      <div style={{ fontSize: 15, color: "var(--mut)", marginBottom: 10 }}>{name}：共 {EVIDENCE_TEST.length} 题，单选。提交后不能修改，只用于看你自己的变化，不计入课程成绩。</div>
      {EVIDENCE_TEST.map((t, i) => (
        <div key={i} style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 6 }}>{i + 1}. {t.q}</div>
          <div style={{ display: "grid", gap: 6 }}>
            {t.options.map((o, k) => {
              const on = picks[i] === k;
              return (
                <button key={k} onClick={() => setPicks(picks.map((p, j) => (j === i ? k : p)))}
                  style={{ textAlign: "left", fontSize: 15, padding: "9px 12px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit",
                    border: `1.5px solid ${on ? "#38BDF8" : "var(--line-strong)"}`, background: on ? "#1E3A8A0F" : "var(--card2)", color: "var(--ink)" }}>
                  <b style={{ color: on ? "#7DD3FC" : "var(--mut)", marginRight: 8 }}>{"ABCD"[k]}</b>{o}
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <Btn onClick={submit} disabled={busy}>{busy ? "提交中…" : "提交"}</Btn>
        {msg && <span role="status" style={{ color: lift(msg.startsWith("✓") ? "#15803D" : "#B91C1C"), fontSize: 15, fontWeight: 700 }}>{msg}</span>}
      </div>
    </div>
  );
}

/** 第 2 次课：选方向（区域产业 + 其他），一句话写理由 */
export function DirectionPick({ saved, onSaved }: { saved?: { key?: string; why?: string }; onSaved: () => void }) {
  const val = saved;
  const [key, setKey] = useState(val?.key || "");
  const [why, setWhy] = useState(val?.why || "");
  const [msg, setMsg] = useState("");
  const save = async () => {
    setMsg("");
    try { await api("/api/me/answer", { body: { session_no: 2, item_key: "direction", answer: { key, why } } }); setMsg("已保存"); onSaved(); }
    catch (e) { setMsg((e as Error).message); }
  };
  return (
    <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: "var(--card2)", border: "1px solid var(--line)" }}>
      <div style={{ fontSize: 15.5, fontWeight: 700, marginBottom: 8 }}>🧭 我的方向{val ? "（已选，可修改）" : ""}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        {DIRECTIONS.map((d) => (
          <button key={d.key} onClick={() => setKey(d.key)} style={{ padding: "8px 14px", borderRadius: 999, fontSize: 15, cursor: "pointer", fontFamily: "inherit", border: `1.5px solid ${key === d.key ? C.primary : "var(--line-strong)"}`, background: key === d.key ? C.primary : "var(--card2)", color: key === d.key ? "#fff" : "var(--ink)" }}>{d.label}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input style={{ ...field, flex: "1 1 280px" }} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="一句话：为什么选这个方向？（兴趣、专业、身边的人和事）" />
        <Btn onClick={save} disabled={!key}>保存</Btn>
      </div>
      {msg && <div style={{ fontSize: 14.5, marginTop: 6, color: msg === "已保存" ? C.ok : C.danger }}>{msg}</div>}
    </div>
  );
}
