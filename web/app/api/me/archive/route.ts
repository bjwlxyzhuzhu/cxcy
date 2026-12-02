import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth";
import { sqlite } from "@/lib/db";
import { computeLifecycle, listWorks, listAwards, listMilestones, evidenceTests, projectOf } from "@/lib/archive";
import { STAGES } from "@/lib/curriculum";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMG = 1_400_000; // data URL 长度上限（约 1MB 图片）
const isHttp = (s: string) => /^https?:\/\/[^\s]{3,}$/i.test(s);
const isImg = (s: string) => /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= MAX_IMG;
const str = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

/** 我的成长档案：生命线 9 阶段、作品库、参赛获奖、里程碑、证据意识前后测 */
export async function GET() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  const c = sqlite();
  return NextResponse.json({
    project: projectOf(c, user.id),
    stages: computeLifecycle(c, user.id),
    works: listWorks(c, user.id),
    awards: listAwards(c, user.id),
    milestones: listMilestones(c, user.id),
    tests: evidenceTests(c, user.id),
  });
}

/**
 * 新增作品版本 / 参赛获奖 / 阶段里程碑。只能新增，不能修改旧记录（版本链不可覆盖）；
 * 教师确认前不计入档案统计；被退回的记录保留，学生可以重新提交一条。
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "未登录" }, { status: 401 });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "请求格式错误" }, { status: 400 }); }
  const c = sqlite();
  const pid = projectOf(c, user.id)?.id || null;
  const today = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10); // 北京时间的今天

  if (b.action === "work") {
    const title = str(b.title, 60), version = str(b.version, 20) || "V0.1", url = str(b.url, 500), note = str(b.note, 1000);
    const stage = ["design", "develop", "deployed", "in_use"].includes(String(b.stage)) ? String(b.stage) : "develop";
    const shot = str(b.screenshot, MAX_IMG + 10);
    if (!title) return NextResponse.json({ error: "请填写作品名称" }, { status: 400 });
    if (url && !isHttp(url)) return NextResponse.json({ error: "作品链接需以 http:// 或 https:// 开头" }, { status: 400 });
    if ((stage === "deployed" || stage === "in_use") && !url) return NextResponse.json({ error: "已部署的作品必须填写可访问的链接" }, { status: 400 });
    if (shot && !isImg(shot)) return NextResponse.json({ error: "截图需为 1MB 以内的 PNG / JPG / WEBP" }, { status: 400 });
    if (c.prepare("select 1 from agent_works where user_id = ? and title = ? and version = ? and status <> 'rejected'").get(user.id, title, version))
      return NextResponse.json({ error: `「${title}」已有 ${version}，请填写新的版本号` }, { status: 409 });
    if (Number((c.prepare("select count(*) n from agent_works where user_id = ?").get(user.id) as { n: number }).n) >= 200) return NextResponse.json({ error: "作品版本过多" }, { status: 400 });
    const r = c.prepare("insert into agent_works (user_id, project_id, title, version, url, stage, note, screenshot) values (?, ?, ?, ?, ?, ?, ?, ?) returning id").get(user.id, pid, title, version, url, stage, note, shot) as { id: string };
    return NextResponse.json({ ok: true, id: r.id });
  }

  if (b.action === "award") {
    const kind = b.kind === "entry" ? "entry" : "award";
    const contest = str(b.contest, 100), rank = str(b.rank, 40), note = str(b.note, 500);
    const level = ["school", "city", "province", "national", "other"].includes(String(b.level)) ? String(b.level) : "school";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(b.award_date || "")) ? String(b.award_date) : "";
    const proof = str(b.proof, MAX_IMG + 10);
    if (!contest) return NextResponse.json({ error: "请填写赛事名称" }, { status: 400 });
    if (kind === "award" && !rank) return NextResponse.json({ error: "请填写获奖等次（如一等奖、银奖）" }, { status: 400 });
    if (date && date > today) return NextResponse.json({ error: "日期不能晚于今天" }, { status: 400 });
    if (proof && !isHttp(proof) && !isImg(proof)) return NextResponse.json({ error: "佐证需为证书图片（1MB 以内）或公示链接" }, { status: 400 });
    if (kind === "award" && !proof) return NextResponse.json({ error: "获奖记录请附证书图片或公示链接，便于教师审核" }, { status: 400 });
    const r = c.prepare("insert into awards (user_id, project_id, kind, contest, level, rank, award_date, proof, note) values (?, ?, ?, ?, ?, ?, ?, ?, ?) returning id").get(user.id, pid, kind, contest, level, rank, date, proof, note) as { id: string };
    return NextResponse.json({ ok: true, id: r.id });
  }

  if (b.action === "milestone") {
    const stage = String(b.stage || "");
    if (!STAGES.some((s) => s.key === stage)) return NextResponse.json({ error: "未知的阶段" }, { status: 400 });
    if (stage === "deploy" || stage === "compete") return NextResponse.json({ error: "部署请在作品库提交，参赛获奖请在荣誉登记里提交" }, { status: 400 });
    const title = str(b.title, 80), note = str(b.note, 1500), proof = str(b.proof_url, 500);
    if (!title || note.length < 10) return NextResponse.json({ error: "请写清标题和不少于 10 个字的说明" }, { status: 400 });
    if (proof && !isHttp(proof)) return NextResponse.json({ error: "佐证链接需以 http:// 或 https:// 开头" }, { status: 400 });
    const users = Math.max(0, Math.min(100000, Math.round(Number(b.real_users) || 0)));
    if (c.prepare("select 1 from lifecycle_milestones where user_id = ? and stage = ? and status = 'submitted'").get(user.id, stage))
      return NextResponse.json({ error: "这个阶段已有一条待教师确认的记录" }, { status: 409 });
    const r = c.prepare("insert into lifecycle_milestones (user_id, project_id, stage, title, note, proof_url, metrics) values (?, ?, ?, ?, ?, ?, ?) returning id").get(user.id, pid, stage, title, note, proof, JSON.stringify(users ? { real_users: users } : {})) as { id: string };
    return NextResponse.json({ ok: true, id: r.id });
  }
  return NextResponse.json({ error: "未知操作" }, { status: 400 });
}
