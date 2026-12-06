"use client";
// 教师数字分身：全站右侧常驻（包括登录页、课堂大屏）。头像与对话都经本平台服务器转发到任课教师自己的数字人站点
// （地址在环境变量 DIGITAL_HUMAN_URL，未配置时不显示）。界面不出现教师真实姓名；登录后才能对话。
import { useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string; err?: boolean };
const GREET = "你好，我是任课老师的数字分身。创新创业、AI 和智能体开发的问题，都可以问我。";
const QUICK = ["怎么找到一个真实的用户问题？", "什么是本体？和我们的项目有什么关系？", "路演时评委最常问什么？"];

export default function TeacherTwin() {
  const [on, setOn] = useState(false);
  const [av, setAv] = useState("/api/digital-human/avatar");
  const [avOk, setAvOk] = useState(true);
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", content: GREET }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(false);
  const [talking, setTalking] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => { fetch("/api/digital-human").then((r) => r.json()).then((j) => { setOn(!!j.enabled); const n = Number(j.avatars) || 1; setAv(`/api/digital-human/avatar?i=${Math.floor(Math.random() * n)}`); }).catch(() => setOn(false)); }, []);
  useEffect(() => { list.current?.scrollTo({ top: 1e9 }); }, [msgs, open]);
  useEffect(() => { if (!open) try { window.speechSynthesis?.cancel(); } catch { /* 忽略 */ } }, [open]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);

  function speak(t: string) {
    if (!voice || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(t.replace(/[#*`>-]/g, "").slice(0, 600));
      u.lang = "zh-CN"; u.onstart = () => setTalking(true); u.onend = u.onerror = () => setTalking(false);
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
    } catch { /* 浏览器不支持朗读则静默 */ }
  }

  async function ask(q0?: string) {
    const q = (q0 ?? input).trim();
    if (!q || busy) return;
    const hist = [...msgs.filter((m) => !m.err).slice(1), { role: "user" as const, content: q }];
    setMsgs((m) => [...m, { role: "user", content: q }, { role: "assistant", content: "" }]);
    setInput(""); setBusy(true); setTalking(true);
    const put = (content: string, err = false) => setMsgs((m) => [...m.slice(0, -1), { role: "assistant", content, err }]);
    let txt = "";
    try {
      const r = await fetch("/api/digital-human/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: hist }) });
      if (!r.ok || !r.body) { const j = await r.json().catch(() => ({})); throw new Error(j.error || "暂时无法回答，请稍后再试"); }
      const rd = r.body.getReader(), dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf("\n\n")) >= 0) {
          const l = buf.slice(0, i); buf = buf.slice(i + 2);
          if (!l.startsWith("data:")) continue;
          let j: { t?: string; error?: string };
          try { j = JSON.parse(l.slice(5)); } catch { continue; }
          if (j.error) throw new Error(j.error);
          if (j.t) { txt += j.t; put(txt); }
        }
      }
      if (!txt) throw new Error("没有收到回答，换个问法试试。");
      speak(txt);
    } catch (e) { put((e as Error).message || "出错了", true); }
    finally { setBusy(false); if (!voice) setTalking(false); }
  }

  if (!on) return null;
  const clean = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "");
  return (
    <div className={"tt" + (open ? " open" : "") + (talking ? " talking" : "")}>
      <button type="button" className="tt-av" onClick={() => setOpen(!open)} aria-label={open ? "收起老师的数字分身" : "和老师的数字分身对话"} title="老师的数字分身">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {avOk ? <img src={av} alt="" onError={() => setAvOk(false)} /> : <span className="tt-fb">师</span>}
        <i className="tt-dot" />
        <span className="tt-tag">数字分身</span>
      </button>
      {open && (
        <section className="tt-panel" aria-label="老师的数字分身">
          <header className="tt-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {avOk ? <img src={av} alt="" /> : <span className="tt-fb sm">师</span>}
            <div><b>老师的数字分身</b><small>基于任课老师的课堂与讲座实录 · AI 生成，仅供参考</small></div>
            <button type="button" onClick={() => { setVoice(!voice); if (voice) window.speechSynthesis?.cancel(); }} aria-pressed={voice} title="语音朗读">{voice ? "🔊" : "🔈"}</button>
            <button type="button" onClick={() => setOpen(false)} aria-label="关闭">×</button>
          </header>
          <div className="tt-msgs" ref={list}>
            {msgs.map((m, i) => (
              <div key={i} className={"tt-msg " + m.role + (m.err ? " err" : "")}>
                {m.content ? clean(m.content) : <span className="tt-typing"><i /><i /><i /></span>}
              </div>
            ))}
            {msgs.length === 1 && <div className="tt-quick">{QUICK.map((q) => <button key={q} type="button" onClick={() => ask(q)}>{q}</button>)}</div>}
          </div>
          <form className="tt-form" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={1} maxLength={1000} placeholder="问老师的数字分身…"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(); } }} />
            <button type="submit" disabled={busy || !input.trim()} aria-label="发送">➤</button>
          </form>
        </section>
      )}
      <style dangerouslySetInnerHTML={{ __html: `
        .tt{position:fixed;right:18px;bottom:108px;z-index:70;display:flex;flex-direction:column;align-items:flex-end}
        .tt-av{position:relative;width:76px;height:76px;border-radius:50%;padding:0;border:3px solid #fff;background:#fff;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 6px rgba(139,123,255,.18);transition:transform .2s}
        .tt-av:hover{transform:scale(1.06)}
        .tt-av img{width:100%;height:100%;border-radius:50%;object-fit:cover;object-position:50% 18%;display:block}
        .tt-fb{display:grid;place-items:center;width:100%;height:100%;border-radius:50%;background:linear-gradient(135deg,#4F6BED,#38D6FF);color:#fff;font-size:28px;font-weight:900}.tt-fb.sm{width:44px;height:44px;flex:none;font-size:18px}
        .tt-dot{position:absolute;right:2px;bottom:6px;width:15px;height:15px;border-radius:50%;background:#3ad07a;border:3px solid #fff}
        .tt-tag{position:absolute;left:50%;bottom:-12px;transform:translateX(-50%);white-space:nowrap;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--pill,linear-gradient(90deg,#4F6BED,#38D6FF));color:#fff}
        .tt.talking .tt-av{animation:ttPulse 1.2s ease-in-out infinite}
        @keyframes ttPulse{0%,100%{box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 6px rgba(56,214,255,.25)}50%{box-shadow:0 10px 30px rgba(0,0,0,.45),0 0 0 14px rgba(56,214,255,.05)}}
        .tt.open .tt-av{display:none}
        .tt-panel{position:fixed;right:18px;bottom:18px;width:min(400px,calc(100vw - 36px));height:min(580px,calc(100vh - 60px));display:flex;flex-direction:column;border-radius:22px;overflow:hidden;background:rgba(18,16,48,.94);backdrop-filter:blur(22px);border:1px solid rgba(255,255,255,.14);box-shadow:0 24px 60px rgba(0,0,0,.55);color:#EEF1FF}
        .tt-head{display:flex;align-items:center;gap:10px;padding:12px 12px 10px;border-bottom:1px solid rgba(255,255,255,.1)}
        .tt-head img{width:44px;height:44px;flex:none;border-radius:50%;object-fit:cover;object-position:50% 18%;background:#fff}
        .tt-head div{flex:1;display:grid;text-align:left}.tt-head b{font-size:15.5px}.tt-head small{font-size:12px;color:#B4BADF}
        .tt-head button{width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#EEF1FF;cursor:pointer;font-size:16px}
        .tt-msgs{flex:1;overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
        .tt-msg{max-width:86%;padding:10px 13px;border-radius:16px;font-size:14.5px;line-height:1.7;white-space:pre-wrap;word-break:break-word}
        .tt-msg.assistant{align-self:flex-start;background:rgba(255,255,255,.08);border-bottom-left-radius:4px}
        .tt-msg.user{align-self:flex-end;background:linear-gradient(120deg,#6D5BFF,#2BB8E6);color:#fff;border-bottom-right-radius:4px}
        .tt-msg.err{color:#FFB4B4}
        .tt-quick{display:grid;gap:6px}
        .tt-quick button{text-align:left;padding:8px 12px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.04);color:#EEF1FF;cursor:pointer;font:inherit;font-size:13.5px}
        .tt-quick button:hover{border-color:#38D6FF}
        .tt-typing{display:inline-flex;gap:4px}.tt-typing i{width:6px;height:6px;border-radius:50%;background:#B4BADF;animation:ttDot 1s infinite}
        .tt-typing i:nth-child(2){animation-delay:.15s}.tt-typing i:nth-child(3){animation-delay:.3s}
        @keyframes ttDot{0%,100%{opacity:.3}50%{opacity:1}}
        .tt-form{display:flex;gap:8px;padding:10px 12px 12px;border-top:1px solid rgba(255,255,255,.1)}
        .tt-form textarea{flex:1;resize:none;max-height:110px;border-radius:14px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#EEF1FF;padding:10px 12px;font:inherit;font-size:14.5px;outline:none}
        .tt-form button{width:44px;border-radius:14px;border:0;background:linear-gradient(120deg,#4F6BED,#38D6FF);color:#fff;font-size:17px;cursor:pointer}
        .tt-form button:disabled{opacity:.45;cursor:not-allowed}
        @media (prefers-reduced-motion:reduce){.tt.talking .tt-av{animation:none}}
        @media print{.tt{display:none}}
      ` }} />
    </div>
  );
}
