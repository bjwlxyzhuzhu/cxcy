"use client";
// 创业OPC园区（three.js · 等距视角 · 明亮低多边形小镇）——表现形式参考作者本人的“智慧监所训练园区”课件：
//   绿地 + 灰色路网（白色虚线）、粉彩四坡屋顶的车间、中央玻璃穹顶（荣誉馆）、喷泉花园、路灯、行驶的小车与树。
//   9 栋楼 = 作品生命线 9 个阶段；点楼：镜头推近、屋顶掀开露出室内（工位、学生、智能体机器人），由页面弹出信息卡。
//   俯视 / 巡视（自动依次参观各楼）/ 夜间（路灯与窗户亮起）。楼的完成状态全部来自成长档案的真实记录。
// WebGL 不可用时回调 onFail，由页面退回二维卡片。
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DRenderer, CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { ROOF } from "@/lib/curriculum";
import type { WorldScene } from "@/lib/worldStore";

export type ParkStage = { key: string; no: number; label: string; icon: string; color: string; status: "done" | "doing" | "todo"; sessions: string };
export type ParkMode = "top" | "tour" | "night";

// 4 列 × 3 行街区；中间两块合并为中央广场（荣誉馆穹顶）
const COLS = [-24, -8, 8, 24], ROWS = [-14, 0, 14];
const SPOT: [number, number][] = [[-24, -14], [-8, -14], [8, -14], [24, -14], [24, 0], [24, 14], [8, 14], [-8, 14], [-24, 14]];
const GARDEN: [number, number] = [-24, 0];
const HALL: [number, number] = [0, 0];

export default function OpcPark3D({ stages, honors, selected, mode, onPick, onFail, scene: sceneSpec = { kind: "park" }, interactive = true, showMe = true }: {
  stages: ParkStage[]; honors: number; selected: string | null; mode: ParkMode; onPick: (key: string | null) => void; onFail: () => void;
  scene?: WorldScene; interactive?: boolean; showMe?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ apply: (sc: WorldScene, sel: string | null, m: ParkMode, inter: boolean) => void } | null>(null);
  const live = useRef({ sceneSpec, selected, mode, interactive }); live.current = { sceneSpec, selected, mode, interactive };
  const pickRef = useRef(onPick); pickRef.current = onPick;
  const modeRef = useRef(mode); modeRef.current = mode;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { onFail(); return; }
    const W = () => el.clientWidth, H = () => el.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W(), H());
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    const labels = new CSS2DRenderer();
    labels.setSize(W(), H());
    Object.assign(labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" });
    el.appendChild(labels.domElement);

    const scene = new THREE.Scene();
    const view = 20;
    const camera = new THREE.OrthographicCamera(-view * (W() / H()), view * (W() / H()), view, -view, 0.1, 500);
    const OFF = new THREE.Vector3(40, 46, 40);
    camera.position.copy(OFF); camera.lookAt(0, 0, 0);
    const hemi = new THREE.HemisphereLight("#ffffff", "#9AD38A", 1.8); scene.add(hemi);
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(26, 40, 14); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 150 });
    scene.add(sun);

    const disposables: { dispose: () => void }[] = [];
    const mat = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.02, flatShading: true, ...extra }); disposables.push(m); return m; };
    const geo = <T extends THREE.BufferGeometry>(g: T) => { disposables.push(g); return g; };
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], cast = true) => { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; return x; };
    const glow: THREE.MeshStandardMaterial[] = []; // 夜间发光的材质（窗户、路灯）

    // ── 地面：外围草地、街区草坪、路网 ──
    const ground = mesh(geo(new THREE.PlaneGeometry(400, 400)), mat("#7ED957"), false);
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const lawnM = mat("#9BEA6F");
    for (const x of COLS) for (const z of ROWS) {
      if (z === 0 && (x === -8 || x === 8)) continue;
      const l = mesh(geo(new THREE.BoxGeometry(13, 0.3, 11)), lawnM, false); l.position.set(x, 0.15, z); scene.add(l);
    }
    const plaza = mesh(geo(new THREE.BoxGeometry(29, 0.3, 11)), mat("#E8EEF3"), false); plaza.position.set(0, 0.15, 0); scene.add(plaza);
    const roadM = mat("#5B6270"), lineM = mat("#F8FAFC"), curbM = mat("#E2E8F0");
    const road = (x: number, z: number, len: number, alongX: boolean) => {
      const r = mesh(geo(new THREE.BoxGeometry(alongX ? len : 3, 0.12, alongX ? 3 : len)), roadM, false); r.position.set(x, 0.06, z); scene.add(r);
      for (let t = -len / 2 + 1; t < len / 2 - 0.5; t += 2.4) {
        const d = mesh(geo(new THREE.BoxGeometry(alongX ? 1.1 : 0.16, 0.02, alongX ? 0.16 : 1.1)), lineM, false);
        d.position.set(alongX ? x + t : x, 0.13, alongX ? z : z + t); scene.add(d);
      }
    };
    for (const z of [-21, -7, 7, 21]) road(0, z, 67, true);
    for (const x of [-32, -16, 16, 32]) road(x, 0, 45, false);
    road(0, -14, 11, false); road(0, 14, 11, false);
    for (const z of [-21, 21]) { const c = mesh(geo(new THREE.BoxGeometry(67, 0.2, 0.3)), curbM, false); c.position.set(0, 0.1, z + (z > 0 ? 1.6 : -1.6)); scene.add(c); }

    // 树
    const rnd = (k: number) => { const x = Math.sin(k * 99.13) * 43758.5453; return x - Math.floor(x); };
    const tree = (x: number, z: number, s = 1, k = 0) => {
      const t = new THREE.Group();
      const trunk = mesh(geo(new THREE.CylinderGeometry(0.15 * s, 0.2 * s, 0.9 * s, 6)), mat("#8B6B4A")); trunk.position.y = 0.45 * s; t.add(trunk);
      const crown = mesh(geo(new THREE.ConeGeometry(0.9 * s, 2.2 * s, 7)), mat(k % 2 ? "#3FAE5A" : "#4CC16A")); crown.position.y = 1.9 * s; t.add(crown);
      t.position.set(x, 0, z); scene.add(t);
    };
    for (let k = 0; k < 70; k++) {
      const a = rnd(k) * Math.PI * 2, r = 40 + rnd(k + 70) * 22;
      tree(Math.cos(a) * r, Math.sin(a) * r * 0.75, 0.9 + rnd(k + 5) * 0.6, k);
    }
    // 路灯（夜间亮）
    for (const x of [-28, -12, 4, 20]) for (const z of [-7, 7]) {
      const pole = mesh(geo(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 6)), mat("#334155")); pole.position.set(x, 1.2, z + 1.9); scene.add(pole);
      const lm = mat("#FEF9C3", { emissive: "#FDE68A", emissiveIntensity: 0 }); glow.push(lm);
      const bulb = mesh(geo(new THREE.SphereGeometry(0.22, 10, 8)), lm); bulb.position.set(x, 2.45, z + 1.9); scene.add(bulb);
    }

    // ── 喷泉花园（西侧） ──
    {
      const [gx, gz] = GARDEN;
      const ring = mesh(geo(new THREE.CylinderGeometry(2.6, 2.8, 0.5, 24)), mat("#F1F5F9")); ring.position.set(gx, 0.4, gz); scene.add(ring);
      const water = mesh(geo(new THREE.CylinderGeometry(2.3, 2.3, 0.1, 24)), mat("#7DD3FC", { emissive: "#38BDF8", emissiveIntensity: 0.15 })); water.position.set(gx, 0.62, gz); scene.add(water);
      const jet = mesh(geo(new THREE.ConeGeometry(0.35, 1.4, 10)), mat("#BAE6FD", { transparent: true, opacity: 0.8 })); jet.position.set(gx, 1.3, gz); scene.add(jet);
      for (const [dx, dz, ry] of [[-4.5, -3, 0.4], [4.5, 3, 0.4], [-4.5, 3, -0.4]]) {
        const bench = mesh(geo(new THREE.BoxGeometry(1.8, 0.25, 0.6)), mat("#B45309")); bench.position.set(gx + dx, 0.6, gz + dz); bench.rotation.y = ry; scene.add(bench);
      }
      const pav = mesh(geo(new THREE.ConeGeometry(1.6, 1, 4)), mat("#F87171")); pav.position.set(gx + 4, 2.4, gz - 3.4); pav.rotation.y = Math.PI / 4; scene.add(pav);
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = mesh(geo(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 6)), mat("#FFFFFF")); p.position.set(gx + 4 + dx, 1.2, gz - 3.4 + dz); scene.add(p); }
      for (let k = 0; k < 6; k++) tree(gx - 5.5 + (k % 3) * 5.5, gz + (k < 3 ? -4.6 : 4.6), 0.7, k);
    }

    let domeMat: THREE.MeshStandardMaterial | null = null;
    // ── 9 栋车间 ──
    type B = { key: string; group: THREE.Group; pos: THREE.Vector3; roof: THREE.Group; roofY: number; lift: number; interior: THREE.Group };
    const bs: B[] = [];
    const curIdx = stages.findIndex((s) => s.status !== "done");
    const person = (shirt: string, cap: string | null, s = 1) => {
      const p = new THREE.Group();
      const body = mesh(geo(new THREE.CapsuleGeometry(0.28 * s, 0.4 * s, 4, 10)), mat(shirt)); body.position.y = 0.55 * s; p.add(body);
      const head = mesh(geo(new THREE.SphereGeometry(0.26 * s, 14, 10)), mat("#F2C9A0")); head.position.y = 1.12 * s; p.add(head);
      const hat = mesh(geo(cap ? new THREE.CylinderGeometry(0.28 * s, 0.3 * s, 0.16 * s, 12) : new THREE.SphereGeometry(0.27 * s, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2.1)), mat(cap || "#3F3A36")); hat.position.y = (cap ? 1.32 : 1.16) * s; p.add(hat);
      p.userData.body = body; return p;
    };
    const robot = () => {
      const r = new THREE.Group();
      const b = mesh(geo(new THREE.CapsuleGeometry(0.3, 0.3, 4, 10)), mat("#F8FAFC")); b.position.y = 0.5; r.add(b);
      const h = mesh(geo(new RoundedBoxGeometry(0.62, 0.48, 0.5, 2, 0.1)), mat("#F8FAFC")); h.position.y = 1.05; r.add(h);
      const face = mesh(geo(new THREE.BoxGeometry(0.46, 0.28, 0.02)), mat("#1E293B")); face.position.set(0, 1.05, 0.26); r.add(face);
      const ant = mesh(geo(new THREE.SphereGeometry(0.07, 8, 6)), mat("#FACC15", { emissive: "#FACC15", emissiveIntensity: 0.6 })); ant.position.y = 1.42; r.add(ant);
      return r;
    };
    stages.forEach((s, i) => {
      const [x, z] = SPOT[i];
      const g = new THREE.Group(); g.position.set(x, 0.3, z); scene.add(g);
      const w = 9, d = 7, h = 2.8, wallM = mat("#F8FAF5"), trimM = mat(ROOF[i]);
      const floor = mesh(geo(new THREE.BoxGeometry(w, 0.1, d)), mat("#E5E7EB"), false); floor.position.y = 0.05; g.add(floor);
      // 四面墙（中空，屋顶掀开后能看到室内）
      for (const [ww, dd, px, pz] of [[w, 0.3, 0, -d / 2], [w, 0.3, 0, d / 2], [0.3, d, -w / 2, 0], [0.3, d, w / 2, 0]] as const) {
        const wall = mesh(geo(new THREE.BoxGeometry(ww, h, dd)), wallM); wall.position.set(px, h / 2, pz); g.add(wall);
      }
      // 墙顶彩色压边（四条，中空，屋顶掀开后能俯看室内）
      for (const [ww, dd, px, pz] of [[w + 0.2, 0.5, 0, -d / 2], [w + 0.2, 0.5, 0, d / 2], [0.5, d + 0.2, -w / 2, 0], [0.5, d + 0.2, w / 2, 0]] as const) {
        const trim = mesh(geo(new THREE.BoxGeometry(ww, 0.25, dd)), trimM); trim.position.set(px, h + 0.1, pz); g.add(trim);
      }
      // 窗户（夜间发光）与门牌
      const winM = mat("#BAE6FD", { emissive: "#FDE68A", emissiveIntensity: 0 }); glow.push(winM);
      for (const wx of [-3, -1.2, 1.2, 3]) { const win = mesh(geo(new THREE.BoxGeometry(1.1, 0.7, 0.05)), winM, false); win.position.set(wx, 1.6, d / 2 + 0.17); g.add(win); }
      for (const wz of [-1.8, 0, 1.8]) { const win = mesh(geo(new THREE.BoxGeometry(0.05, 0.7, 1.1)), winM, false); win.position.set(w / 2 + 0.17, 1.6, wz); g.add(win); }
      const plate = mesh(geo(new THREE.BoxGeometry(3.4, 0.7, 0.08)), mat("#0F172A"), false); plate.position.set(0, h - 0.55, d / 2 + 0.2); g.add(plate);
      const plateLine = mesh(geo(new THREE.BoxGeometry(3.4, 0.08, 0.1)), mat(ROOF[i], { emissive: ROOF[i], emissiveIntensity: 0.4 }), false); plateLine.position.set(0, h - 0.95, d / 2 + 0.2); g.add(plateLine);
      const door = mesh(geo(new THREE.BoxGeometry(1.4, 1.3, 0.06)), mat("#475569"), false); door.position.set(-3.2, 0.65, d / 2 + 0.18); g.add(door);
      // 室内：工位、学生、智能体机器人、白板（完成度越高人越多，只是画面）
      const interior = new THREE.Group(); g.add(interior);
      const desk = mesh(geo(new THREE.BoxGeometry(4.2, 0.6, 0.9)), mat(ROOF[i])); desk.position.set(0.6, 0.4, -0.6); interior.add(desk);
      const n = s.status === "done" ? 4 : s.status === "doing" ? 3 : 2;
      for (let k = 0; k < n; k++) { const p = person("#EA580C", k % 2 ? "#1E3A8A" : null); p.position.set(-0.8 + k * 1.1, 0.1, 0.5); p.rotation.y = Math.PI; interior.add(p); }
      const bot = robot(); bot.position.set(-2.8, 0.1, 1.2); interior.add(bot);
      const board = mesh(geo(new THREE.BoxGeometry(3.2, 1.4, 0.1)), mat("#0F172A")); board.position.set(1.6, 1.6, -d / 2 + 0.3); interior.add(board);
      // 四坡屋顶（可掀开）
      const roof = new THREE.Group(); roof.position.y = h + 0.2; g.add(roof);
      const cone = mesh(geo(new THREE.ConeGeometry(1, 1, 4)), mat(ROOF[i]));
      cone.rotation.y = Math.PI / 4; cone.scale.set((w + 1) * 0.72, 2.2, (d + 1) * 0.72); cone.position.y = 1.1; roof.add(cone);
      // 已完成：屋脊插一面绿旗
      if (s.status === "done") {
        const pole = mesh(geo(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 6)), mat("#475569")); pole.position.set(0, 2.9, 0); roof.add(pole);
        const flag = mesh(geo(new THREE.PlaneGeometry(1, 0.6)), mat("#22C55E", { side: THREE.DoubleSide })); flag.position.set(0.5, 3.4, 0); roof.add(flag); flag.userData.flag = true;
      }
      // 名牌：深色底 + 彩色编号（HTML，不随缩放模糊）
      const tag = document.createElement("div");
      tag.className = "pk-tag" + (i === curIdx ? " cur" : "");
      tag.style.setProperty("--c", ROOF[i]);
      tag.innerHTML = `<i></i><b></b>${s.status === "done" ? "<em>✓</em>" : ""}`;
      (tag.querySelector("i") as HTMLElement).textContent = String(s.no).padStart(2, "0");
      (tag.querySelector("b") as HTMLElement).textContent = s.label;
      tag.style.pointerEvents = "auto";
      tag.addEventListener("click", (e) => { e.stopPropagation(); pickRef.current(s.key); });
      const l = new CSS2DObject(tag); l.position.set(-w / 2 + 1, h + 4.6, 0); g.add(l);
      bs.push({ key: s.key, group: g, pos: new THREE.Vector3(x, 0, z), roof, roofY: h + 0.2, lift: 0, interior });
    });

    // ── 中央荣誉馆：玻璃穹顶 + 黄色环带 ──
    {
      const g = new THREE.Group(); g.position.set(HALL[0], 0.3, HALL[1]); scene.add(g);
      const base = mesh(geo(new THREE.CylinderGeometry(5, 5.3, 0.6, 32)), mat("#F8FAFC")); base.position.y = 0.3; g.add(base);
      const ring = mesh(geo(new THREE.TorusGeometry(5.6, 0.25, 8, 48)), mat("#FACC15", { emissive: "#FACC15", emissiveIntensity: honors ? 0.5 : 0.15 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.4; g.add(ring);
      const wall = mesh(geo(new THREE.CylinderGeometry(4, 4, 1.4, 32)), mat("#E2E8F0")); wall.position.y = 1.3; g.add(wall);
      domeMat = mat("#BFDBFE", { transparent: true, opacity: 0.55, metalness: 0.3, roughness: 0.2 });
      const dome = mesh(geo(new THREE.SphereGeometry(4, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2)), domeMat); dome.position.y = 2; g.add(dome);
      // 指挥中心（穹顶内）：环形控制台 + 中央全息柱，夜间发光
      const holoM = mat("#22D3EE", { emissive: "#22D3EE", emissiveIntensity: 0, transparent: true, opacity: 0.7 }); glow.push(holoM);
      const holo = mesh(geo(new THREE.CylinderGeometry(0.9, 0.9, 2.6, 16, 1, true)), holoM); holo.position.y = 2.6; g.add(holo);
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const desk = mesh(geo(new RoundedBoxGeometry(1.6, 0.6, 0.7, 2, 0.1)), mat("#1E293B")); desk.position.set(Math.cos(a) * 2.6, 1.5, Math.sin(a) * 2.6); desk.rotation.y = -a; g.add(desk); }
      const lineM = new THREE.LineBasicMaterial({ color: "#475569" }); disposables.push(lineM);
      const frame = new THREE.LineSegments(geo(new THREE.WireframeGeometry(geo(new THREE.SphereGeometry(4.02, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)))), lineM);
      frame.position.y = 2; g.add(frame);
      const trophy = mesh(geo(new THREE.CylinderGeometry(0.5, 0.25, 1.2, 10)), mat(honors ? "#F59E0B" : "#CBD5E1", { emissive: honors ? "#F59E0B" : "#000", emissiveIntensity: honors ? 0.4 : 0 })); trophy.position.y = 2.8; g.add(trophy);
      const tag = document.createElement("div"); tag.className = "pk-tag"; tag.style.setProperty("--c", "#FACC15");
      tag.innerHTML = "<i>★</i><b>荣誉馆</b>";
      tag.style.pointerEvents = "auto"; tag.addEventListener("click", (e) => { e.stopPropagation(); pickRef.current("honor"); });
      const l = new CSS2DObject(tag); l.position.set(0, 8.5, 0); g.add(l);
      bs.push({ key: "honor", group: g, pos: new THREE.Vector3(HALL[0], 0, HALL[1]), roof: new THREE.Group(), roofY: 0, lift: 0, interior: new THREE.Group() });
    }

    // ── 夜空星环（教师上课 / 指挥中心场景）：悬浮在穹顶上空的刻度环 + 9 段阶段色弧 + 光团粒子；只作氛围，不表示数据 ──
    const ringG = new THREE.Group(); ringG.position.set(HALL[0], 15, HALL[1]); ringG.visible = false; scene.add(ringG);
    {
      const RR = 13;
      const tickM = new THREE.MeshBasicMaterial({ color: "#E2E8F0", transparent: true, opacity: 0.85 }); disposables.push(tickM);
      const tickG = geo(new THREE.BoxGeometry(0.18, 0.08, 1.6));
      const ticks = new THREE.InstancedMesh(tickG, tickM, 120); disposables.push(ticks);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);
      for (let k = 0; k < 120; k++) { const a = (k / 120) * Math.PI * 2; q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a + Math.PI / 2); m4.compose(new THREE.Vector3(Math.cos(a) * RR, 0, Math.sin(a) * RR), q, sc); ticks.setMatrixAt(k, m4); }
      ringG.add(ticks);
      ROOF.forEach((c, k) => {
        const am = new THREE.MeshBasicMaterial({ color: c }); disposables.push(am);
        const arc = new THREE.Mesh(geo(new THREE.TorusGeometry(RR + 1.8, 0.16, 6, 32, (Math.PI * 2) / 9 - 0.12)), am);
        arc.rotation.x = Math.PI / 2; arc.rotation.z = (k / 9) * Math.PI * 2; ringG.add(arc);
      });
      const dashM = new THREE.MeshBasicMaterial({ color: "#38BDF8", transparent: true, opacity: 0.5 }); disposables.push(dashM);
      const inner = new THREE.Mesh(geo(new THREE.TorusGeometry(RR - 2.4, 0.05, 4, 96)), dashM); inner.rotation.x = Math.PI / 2; ringG.add(inner);
      // 光团：中心白色 + 周围彩色
      const cloudPts = (n: number, r: number, cx: number, cz: number) => { const a: number[] = []; for (let k = 0; k < n; k++) { const u = Math.random() * Math.PI * 2, v = Math.acos(2 * Math.random() - 1), rr = r * Math.cbrt(Math.random()); a.push(cx + rr * Math.sin(v) * Math.cos(u), rr * Math.cos(v) * 0.5, cz + rr * Math.sin(v) * Math.sin(u)); } return a; };
      const addCloud = (pos: number[], color: string, size: number) => { const bg = geo(new THREE.BufferGeometry()); bg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); const pm = new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }); disposables.push(pm); ringG.add(new THREE.Points(bg, pm)); };
      addCloud(cloudPts(500, 2.6, 0, 0), "#F8FAFC", 0.16);
      ["#22D3EE", "#818CF8", "#FBBF24", "#F472B6", "#FB923C", "#4ADE80", "#F87171", "#A3E635", "#60A5FA"].forEach((c, k) => { const a = (k / 9) * Math.PI * 2; addCloud(cloudPts(140, 1.3, Math.cos(a) * 7.5, Math.sin(a) * 7.5), c, 0.14); });
    }

    // ── 小车：沿外环路行驶 ──
    const cars: { g: THREE.Group; t: number; speed: number }[] = [];
    const loop = new THREE.CurvePath<THREE.Vector3>();
    const P = (x: number, z: number) => new THREE.Vector3(x, 0.45, z);
    loop.add(new THREE.LineCurve3(P(-32, -21), P(32, -21))); loop.add(new THREE.LineCurve3(P(32, -21), P(32, 21)));
    loop.add(new THREE.LineCurve3(P(32, 21), P(-32, 21))); loop.add(new THREE.LineCurve3(P(-32, 21), P(-32, -21)));
    for (const [k, col] of [[0, "#FACC15"], [0.27, "#3B82F6"], [0.55, "#F8FAFC"], [0.8, "#EF4444"]] as [number, string][]) {
      const c = new THREE.Group();
      const body = mesh(geo(new RoundedBoxGeometry(1.8, 0.6, 1, 2, 0.15)), mat(col)); c.add(body);
      const top = mesh(geo(new RoundedBoxGeometry(1, 0.45, 0.9, 2, 0.12)), mat("#E0F2FE")); top.position.set(-0.1, 0.45, 0); c.add(top);
      scene.add(c); cars.push({ g: c, t: k, speed: 0.02 + k * 0.006 });
    }

    // ── 学生小人：站在当前阶段门口；完成的阶段越多，身边的智能体伙伴越多（只是画面反馈，不计分） ──
    const me = person("#EA580C", null, 1.2);
    const at = SPOT[curIdx === -1 ? 8 : curIdx];
    me.position.set(at[0] - 3.2, 0.3, at[1] + 5.2); scene.add(me); me.visible = showMe;
    const meTag = document.createElement("div"); meTag.className = "pk-me"; meTag.textContent = "我";
    const ml = new CSS2DObject(meTag); ml.position.set(0, 2.2, 0); me.add(ml);
    const buddies: THREE.Mesh[] = [];
    const reached = stages.filter((s) => s.status === "done").length;
    for (let k = 0; k < Math.min(5, Math.ceil(reached / 2)); k++) {
      const b = mesh(geo(new THREE.IcosahedronGeometry(0.24, 0)), mat(["#0891B2", "#6366F1", "#10B981", "#F59E0B", "#EC4899"][k], { emissive: "#ffffff", emissiveIntensity: 0.15 }));
      b.visible = showMe; scene.add(b); buddies.push(b);
    }

    // ── 镜头 ──
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08; controls.enableRotate = false;
    controls.minZoom = 0.5; controls.maxZoom = 3.5; controls.screenSpacePanning = true;
    const goal = { target: new THREE.Vector3(0, 0, 0), zoom: 1 };
    const fitZoom = () => {
      const z0 = camera.zoom; camera.zoom = 1; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
      let mx = 0.01, my = 0.01;
      for (const x of [-34, 34]) for (const z of [-23, 23]) for (const y of [0, 8]) { const q = new THREE.Vector3(x, y, z).sub(controls.target).project(camera); mx = Math.max(mx, Math.abs(q.x)); my = Math.max(my, Math.abs(q.y)); }
      camera.zoom = z0; camera.updateProjectionMatrix();
      return Math.min(2.4, 1.0 / Math.max(mx, my));
    };
    let baseZoom = fitZoom(); goal.zoom = baseZoom; camera.zoom = baseZoom; camera.updateProjectionMatrix();
    let animating = true, focused: string | null = null, drift = false;
    const base = new THREE.Vector3();
    /** 切换场景：白天全景 / 推近某栋楼 / 荣誉馆 / 夜空星环 / 指挥中心；镜头平滑飞过去 */
    const apply = (sc: WorldScene, sel: string | null, m: ParkMode, inter: boolean) => {

      const night = m === "night"; // 只有学生在园区页主动选“夜间”才变暗；教师与后台场景一律白天（背景不用深色）
      renderer.setClearColor(night ? "#0B1220" : "#8EDB6A");
      hemi.intensity = night ? 0.35 : 1.8; sun.intensity = night ? 0.25 : 1.6;
      for (const g of glow) g.emissiveIntensity = night ? 1.1 : 0;
      ringG.visible = sc.kind === "night" || sc.kind === "command";
      if (domeMat) domeMat.opacity = sc.kind === "command" || sc.kind === "hall" ? 0.18 : 0.55;
      labels.domElement.style.display = inter ? "" : "none"; // 名牌只在可点击的园区页显示，背景场景保持干净
      el.classList.toggle("pk-off", !inter);
      renderer.domElement.style.pointerEvents = inter ? "auto" : "none";
      controls.enabled = inter;
      drift = !inter;
      const key = sc.kind === "building" ? sc.key : sc.kind === "hall" || sc.kind === "command" ? "honor" : sc.kind === "park" && inter ? sel : null;
      focused = sc.kind === "building" ? sc.key : sc.kind === "park" && inter ? sel : null;
      const b = bs.find((x) => x.key === key);
      if (sc.kind === "night") { base.set(0, 9, 0); goal.zoom = baseZoom * 0.95; }
      else if (b) {
        // 交互园区：目标往画面下方偏，楼显示在信息卡上方；背景场景：楼放在画面右侧，把左侧留给面板
        base.copy(b.pos).add(inter ? new THREE.Vector3(3, 0, 3) : new THREE.Vector3(-4, 0, 4));
        goal.zoom = Math.min(3.5, baseZoom * (sc.kind === "command" ? 1.9 : sc.kind === "hall" ? 2.3 : 2.4));
      } else { base.set(0, 0, 0); goal.zoom = baseZoom; }
      goal.target.copy(base); animating = true;
    };
    apply(live.current.sceneSpec, live.current.selected, live.current.mode, live.current.interactive);
    api.current = { apply };
    controls.addEventListener("start", () => { animating = false; });

    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let hover: B | null = null, downAt = 0, downXY = [0, 0];
    const hit = (ev: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const h = ray.intersectObjects(bs.map((b) => b.group), true)[0];
      if (!h) return null;
      let o: THREE.Object3D | null = h.object;
      while (o && !bs.some((b) => b.group === o)) o = o.parent;
      return bs.find((b) => b.group === o) || null;
    };
    const onMove = (ev: PointerEvent) => { const b = hit(ev); if (b !== hover) { hover = b; renderer.domElement.style.cursor = b ? "pointer" : "grab"; } };
    const onDown = (ev: PointerEvent) => { downAt = performance.now(); downXY = [ev.clientX, ev.clientY]; };
    const onUp = (ev: PointerEvent) => { if (performance.now() - downAt > 350 || Math.hypot(ev.clientX - downXY[0], ev.clientY - downXY[1]) > 6) return; const b = hit(ev); pickRef.current(b ? b.key : null); };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);

    const ro = new ResizeObserver(() => {
      const a = W() / H();
      Object.assign(camera, { left: -view * a, right: view * a, top: view, bottom: -view });
      camera.updateProjectionMatrix(); renderer.setSize(W(), H()); labels.setSize(W(), H());
      const t0 = controls.target.clone(); controls.target.set(0, 0, 0); baseZoom = fitZoom(); controls.target.copy(t0);
      api.current?.apply(live.current.sceneSpec, live.current.selected, live.current.mode, live.current.interactive);
    });
    ro.observe(el);

    const clock = new THREE.Clock();
    let raf = 0, stopped = false, tourAt = -10, tourIdx = -1, last = 0;
    const tick = () => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const t = clock.getElapsedTime(), dt = Math.min(0.05, t - last); last = t;
      // 巡视：每 5 秒参观下一栋楼
      if (live.current.interactive && modeRef.current === "tour" && t - tourAt > 5) { tourAt = t; tourIdx = (tourIdx + 1) % bs.length; pickRef.current(bs[tourIdx].key); }
      // 屋顶掀开 / 合上
      for (const b of bs) {
        const want = b.key === focused ? 1 : 0;
        b.lift += (want - b.lift) * 0.08;
        b.roof.position.y = b.roofY + b.lift * 7; b.roof.rotation.z = b.lift * 0.25;
        b.roof.visible = b.lift < 0.97;
        b.roof.children.forEach((o) => { if (o.userData.flag) o.rotation.y = Math.sin(t * 3) * 0.3; });
        b.interior.children.forEach((p, k) => { if (p.userData.body) p.position.y = 0.1 + Math.abs(Math.sin(t * 4 + k)) * 0.08 * b.lift; });
      }
      for (const c of cars) {
        c.t = (c.t + c.speed * dt) % 1;
        const p = loop.getPointAt(c.t), q = loop.getPointAt((c.t + 0.002) % 1);
        c.g.position.copy(p); c.g.rotation.y = Math.atan2(-(q.z - p.z), q.x - p.x);
      }
      me.position.y = 0.3 + Math.abs(Math.sin(t * 3)) * 0.12;
      if (ringG.visible) { ringG.rotation.y = t * 0.05; }
      // 背景场景：镜头缓慢漂移，画面一直“活着”
      if (drift) { goal.target.set(base.x + Math.sin(t * 0.12) * 2.5, base.y, base.z + Math.cos(t * 0.1) * 2); animating = true; }
      buddies.forEach((b, k) => { const a = t * 1.2 + (k / buddies.length) * Math.PI * 2; b.position.set(me.position.x + Math.cos(a) * 1.3, 2 + Math.sin(t * 2 + k) * 0.2, me.position.z + Math.sin(a) * 1.3); b.rotation.y = t * 2; });
      if (animating) {
        controls.target.lerp(goal.target, 0.08);
        camera.position.lerp(goal.target.clone().add(OFF), 0.08);
        camera.zoom += (goal.zoom - camera.zoom) * 0.08; camera.updateProjectionMatrix();
        if (camera.position.distanceTo(goal.target.clone().add(OFF)) < 0.05 && Math.abs(goal.zoom - camera.zoom) < 0.005) animating = false;
      }
      controls.update();
      renderer.render(scene, camera); labels.render(scene, camera);
    };
    tick();
    return () => {
      stopped = true; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      disposables.forEach((d) => d.dispose()); renderer.dispose(); el.innerHTML = ""; api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(stages), honors]);

  useEffect(() => { api.current?.apply(sceneSpec, selected, mode, interactive); }, [JSON.stringify(sceneSpec), selected, mode, interactive]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={host} style={{ position: "absolute", inset: 0, overflow: "hidden", zIndex: 0, isolation: "isolate" }}>
      <style dangerouslySetInnerHTML={{ __html: `
        .pk-tag{position:relative;display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.96);border:1px solid #CBD5E1;border-left:4px solid var(--c);color:#0F172A;padding:6px 12px;border-radius:3px;white-space:nowrap;cursor:pointer;font-family:inherit;box-shadow:0 6px 16px rgba(15,23,42,.18)}
        .pk-tag::after{content:"";position:absolute;left:-4px;top:100%;width:2px;height:40px;background:var(--c);opacity:.85}
        .pk-tag i{font-style:normal;font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:800;font-size:13px;color:color-mix(in srgb,var(--c) 65%,#000)}
        .pk-tag b{font-size:15px;font-weight:700}
        html.big .pk-tag b{font-size:32px} html.big .pk-tag i{font-size:32px} html.big .pk-me{font-size:32px}
        .pk-tag em{font-style:normal;color:#15803D;font-weight:900}
        .pk-tag.cur{box-shadow:0 0 0 2px #FACC15,0 0 18px rgba(250,204,21,.7);animation:pkp 1.6s ease-in-out infinite}
        .pk-off .pk-tag{pointer-events:none!important;cursor:default}
        .pk-me{background:#EA580C;color:#fff;font-weight:800;font-size:12px;padding:1px 8px;border-radius:999px}
        @keyframes pkp{0%,100%{box-shadow:0 0 0 2px #FACC15,0 0 10px rgba(250,204,21,.4)}50%{box-shadow:0 0 0 2px #FACC15,0 0 24px rgba(250,204,21,.9)}}
      ` }} />
    </div>
  );
}
