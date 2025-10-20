// ======================================================
// 🌌 HpylgV1 v1.6 — “Reactive Multi-Stem Space + Transport”
// ------------------------------------------------------
// - Fully reactive multi-stem routing (Bass, Drums, Vocals, Other)
// - Integrated with AudioSoil v1.6 (play / pause / stop working cleanly)
// - Added ⏹ Stop button + playback state sync
// - Fog, bloom, dust, and camera retained
// - ✅ Build-safe, warning-free TypeScript
// ======================================================

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { AudioSoil } from "./core/AudioSoil.js";

// ---------- AUDIO ENGINE ----------
const soil = new AudioSoil();

// ---------- ROUTING MAP ----------
type StemName = "master" | "drums" | "bass" | "vocals" | "other";
type NodeName = "BassNode" | "DrumNode" | "VocalNode" | "OtherNode";

const availableStems: Set<StemName> = new Set(["master"]);
let routing: Record<NodeName, StemName> = {
  BassNode: "bass",
  DrumNode: "drums",
  VocalNode: "vocals",
  OtherNode: "other",
};

// ---------- UI ----------
const ui = document.createElement("div");
ui.style.position = "absolute";
ui.style.top = "10px";
ui.style.left = "10px";
ui.style.zIndex = "10";
ui.style.color = "#aaccff";
ui.style.fontFamily = "monospace";
ui.style.background = "rgba(3,5,17,0.5)";
ui.style.padding = "8px 10px";
ui.style.borderRadius = "10px";
ui.style.backdropFilter = "blur(6px)";
ui.innerHTML = `
  <input type="file" id="fileInput" accept="audio/*" style="display:none;" multiple>
  <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
    <button id="loadBtn">🎵 Load Track / Stems</button>
    <button id="playBtn" disabled>▶ Play</button>
    <button id="stopBtn" disabled>⏹ Stop</button>
    <span id="status">Idle</span>
  </div>
  <div id="routing" style="margin-top:8px; display:grid; grid-template-columns: auto auto; gap:6px; align-items:center;"></div>
`;
document.body.appendChild(ui);

const fileInput = ui.querySelector("#fileInput") as HTMLInputElement;
const loadBtn = ui.querySelector("#loadBtn") as HTMLButtonElement;
const playBtn = ui.querySelector("#playBtn") as HTMLButtonElement;
const stopBtn = ui.querySelector("#stopBtn") as HTMLButtonElement;
const statusEl = ui.querySelector("#status") as HTMLElement;
const routingEl = ui.querySelector("#routing") as HTMLDivElement;

loadBtn.onclick = () => fileInput.click();

fileInput.onchange = async () => {
  const files = fileInput.files;
  if (!files || files.length === 0) return;

  statusEl.textContent = "Loading...";
  playBtn.disabled = true;
  stopBtn.disabled = true;

  if (files.length === 1) {
    const url = URL.createObjectURL(files[0]);
    await soil.load(url);
    availableStems.clear();
    availableStems.add("master");
  } else {
    const guessStem = (name: string): StemName => {
      const n = name.toLowerCase();
      if (n.includes("drum")) return "drums";
      if (n.includes("bass")) return "bass";
      if (n.includes("vocal") || n.includes("vox")) return "vocals";
      if (n.includes("other") || n.includes("misc")) return "other";
      return "master";
    };
    const mapper: Record<StemName, string> = {} as any;
    for (const f of Array.from(files)) {
      const stem = guessStem(f.name);
      mapper[stem] = URL.createObjectURL(f);
    }
    await soil.load(mapper);
    availableStems.clear();
    (Object.keys(mapper) as StemName[]).forEach((k) => availableStems.add(k));
  }

  const ensure = (stem: StemName): StemName =>
    availableStems.has(stem)
      ? stem
      : (availableStems.values().next().value as StemName);

  routing.BassNode = ensure("bass");
  routing.DrumNode = ensure("drums");
  routing.VocalNode = ensure("vocals");
  routing.OtherNode = ensure("other");

  buildRoutingUI();
  statusEl.textContent = "Loaded ✅";
  playBtn.disabled = false;
  stopBtn.disabled = false;
};

// ---------- Playback ----------
playBtn.onclick = () => {
  if (!soil.isReady()) return;

  if (soil.isPlaying) {
    soil.pause();
    playBtn.textContent = "▶ Play";
    statusEl.textContent = "Paused";
  } else {
    soil.play();
    playBtn.textContent = "⏸ Pause";
    statusEl.textContent = "Playing 🎶";
  }
};

stopBtn.onclick = () => {
  soil.stop();
  playBtn.textContent = "▶ Play";
  statusEl.textContent = "Stopped";
};

// ---------- Routing UI ----------
function buildRoutingUI() {
  routingEl.innerHTML = "";
  const nodes: NodeName[] = ["BassNode", "DrumNode", "VocalNode", "OtherNode"];
  for (const node of nodes) {
    const label = document.createElement("div");
    label.textContent = node;
    const select = document.createElement("select");
    select.style.background = "rgba(10,20,60,0.45)";
    select.style.color = "#cfe3ff";
    select.style.border = "1px solid rgba(120,150,220,0.35)";
    select.style.borderRadius = "8px";
    select.style.padding = "4px 6px";
    select.style.fontFamily = "monospace";

    const stemsOptions = Array.from(availableStems);
    if (!stemsOptions.includes("master")) stemsOptions.unshift("master");
    for (const s of stemsOptions) {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      if (routing[node] === s) opt.selected = true;
      select.appendChild(opt);
    }
    select.onchange = () => (routing[node] = select.value as StemName);
    routingEl.appendChild(label);
    routingEl.appendChild(select);
  }
}

// ---------- SCENE ----------
const canvas = document.createElement("canvas");
document.body.style.margin = "0";
document.body.style.overflow = "hidden";
document.body.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(window.devicePixelRatio);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020312);
scene.fog = new THREE.FogExp2(0x020312, 0.08);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 3.2);

const ambient = new THREE.AmbientLight(0x3344ff, 0.3);
scene.add(ambient);
const dir = new THREE.DirectionalLight(0xffffff, 1.0);
dir.position.set(2, 2, 3);
scene.add(dir);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.04;
controls.enableZoom = true;
controls.enablePan = true;
controls.zoomSpeed = 1.0;
controls.minDistance = 1.2;
controls.maxDistance = 14;

// ---------- DUST ----------
const dustCount = 1600;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount * 3; i++) dustPos[i] = (Math.random() - 0.5) * 10;
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
const dustMat = new THREE.PointsMaterial({
  color: 0xffffff,
  size: 0.01,
  transparent: true,
  opacity: 0.4,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const dust = new THREE.Points(dustGeo, dustMat);
scene.add(dust);

// ---------- POSTFX ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  1.6,
  0.7,
  0.0
);
composer.addPass(bloomPass);

// ---------- VISUAL NODES ----------
interface VisualNode {
  group: THREE.Object3D;
  update(energy: number, _t?: number): void;
}

// BassNode
class BassNode implements VisualNode {
  group = new THREE.Group();
  private mesh: THREE.Mesh;
  constructor() {
    const geo = new THREE.SphereGeometry(1, 96, 96);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x3377ff),
      metalness: 0.8,
      roughness: 0.15,
      emissive: 0x0044ff,
      emissiveIntensity: 1.5,
      transparent: true,
      opacity: 0.98,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.group.add(this.mesh);
  }
  update(e: number, _t?: number) {
    const s = 1 + e * 2.8;
    this.mesh.scale.setScalar(s);
    (this.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity =
      1.1 + e * 8.0;
    this.mesh.rotation.y += 0.008;
    this.mesh.rotation.x += 0.004;
    bloomPass.strength = 1.5 + e * 2.2;
  }
}

// DrumNode
class DrumNode implements VisualNode {
  group = new THREE.Group();
  private rings: THREE.Mesh[] = [];
  constructor() {
    const radii = [1.3, 1.6, 1.9];
    for (const r of radii) {
      const geo = new THREE.TorusGeometry(r, 0.03, 8, 128);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x88ccff,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(geo, mat);
      this.group.add(ring);
      this.rings.push(ring);
    }
  }
  update(e: number) {
    const kick = 1 + Math.min(e * 10.0, 1.2);
    this.rings.forEach((r, i) => {
      r.scale.setScalar(kick);
      (r.material as THREE.MeshBasicMaterial).opacity =
        0.15 + Math.min(e * 2, 0.5);
      r.rotation.z += 0.003 + i * 0.001;
    });
  }
}

// VocalNode
class VocalNode implements VisualNode {
  group = new THREE.Group();
  private sprite: THREE.Sprite;
  private hue = 0;
  constructor() {
    const map = new THREE.TextureLoader().load(
      (() => {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d")!;
        const g = ctx.createRadialGradient(
          size / 2,
          size / 2,
          4,
          size / 2,
          size / 2,
          size / 2
        );
        g.addColorStop(0, "rgba(255,255,255,1.0)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        return canvas.toDataURL();
      })()
    );
    const mat = new THREE.SpriteMaterial({
      map,
      transparent: true,
      blending: THREE.AdditiveBlending,
      opacity: 0.4,
    });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.scale.set(3.2, 3.2, 1);
    this.group.add(this.sprite);
  }
  update(e: number) {
    const scale = 3.0 + e * 6.0;
    this.sprite.scale.set(scale, scale, 1);
    (this.sprite.material as THREE.SpriteMaterial).opacity = 0.25 + e * 2.5;
    this.hue = (this.hue + 0.001) % 1;
    const c = new THREE.Color().setHSL(
      (this.hue + e * 0.1) % 1,
      0.6,
      0.6
    );
    (this.sprite.material as THREE.SpriteMaterial).color = c;
  }
}

// OtherNode
class OtherNode implements VisualNode {
  group = new THREE.Group();
  update(e: number) {
    const targetOpacity = 0.25 + e * 1.5;
    dustMat.opacity = THREE.MathUtils.lerp(
      dustMat.opacity,
      targetOpacity,
      0.1
    );
    dustMat.size = THREE.MathUtils.lerp(dustMat.size, 0.01 + e * 0.02, 0.1);
  }
}

// ---------- Instantiate ----------
const bassNode = new BassNode();
const drumNode = new DrumNode();
const vocalNode = new VocalNode();
const otherNode = new OtherNode();
scene.add(bassNode.group, drumNode.group, vocalNode.group, otherNode.group);

// ---------- ANIMATION ----------
let hue = 0;
function energyForStem(stem: StemName): number {
  if (!availableStems.has(stem)) {
    if (availableStems.has("master")) return soil.getStemEnergy("master");
    for (const s of availableStems) return soil.getStemEnergy(s);
    return 0;
  }
  return soil.getStemEnergy(stem);
}

function animate() {
  requestAnimationFrame(animate);
  const t = performance.now() * 0.001;
  hue = (hue + 0.001) % 1;
  dir.color.setHSL(hue, 0.6, 0.6);
  controls.update();

  if (soil.isReady()) {
    bassNode.update(energyForStem(routing.BassNode), t);
    drumNode.update(energyForStem(routing.DrumNode), t);
    vocalNode.update(energyForStem(routing.VocalNode), t);
    otherNode.update(energyForStem(routing.OtherNode), t);
  }

  composer.render();
}
animate();

// ---------- RESIZE ----------
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
