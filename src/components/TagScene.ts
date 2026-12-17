import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { AVATAR_PALETTE, AVATAR_SIZE, OUTFITS, styleColor, type AvatarBase, type Style } from "@/game/avatar";
import type { TagFrame } from "@/game/tag";

export type Look = { avatar: string | null; avatarBase: AvatarBase };
export type Runner = {
  player: TagFrame["players"][number];
  x: number;
  y: number;
  lean: number;
  step: number;
  base?: AvatarBase;
  style: Style;
  avatar: string | null;
  face: HTMLCanvasElement;
};

// 직교 카메라와 2D 대체 화면의 바닥 투영. 머리와 귀가 잘리지 않도록 위쪽 공간을 확보한다.
export const WIDTH = 25;
export const HEIGHT = 21.5;
export const DEPTH = 0.76;
export const ORIGIN = 0.8;
export const sizeFor = (count: number) => count <= 8 ? 1.24 : count <= 18 ? 1.06 : 0.88;

function oval(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
  ctx.fill();
}

// 3D 텍스처와 2D 대체 화면이 같은 원본을 사용한다. 그림이 바뀔 때만 다시 만든다.
export function faceCanvas(avatar: string | null) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = AVATAR_SIZE * 6;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(6, 6);
  const skin = ctx.createLinearGradient(0, 0, 0, 20);
  skin.addColorStop(0, "#fff8ec");
  skin.addColorStop(1, "#ffdaae");
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.roundRect(0, 0, 20, 20, 9);
  ctx.fill();
  if (avatar && /[1-8]/.test(avatar)) {
    for (let i = 0; i < AVATAR_SIZE ** 2; i++) {
      const paint = AVATAR_PALETTE[Number(avatar[i]) - 1];
      if (!paint) continue;
      ctx.fillStyle = paint[1];
      ctx.fillRect(i % AVATAR_SIZE, Math.floor(i / AVATAR_SIZE), 1, 1);
    }
  } else {
    for (const sign of [-1, 1]) {
      const x = 10 + sign * 4.1;
      oval(ctx, "#ff9f99", 10 + sign * 6.4, 13, 1.85, 1.25);
      oval(ctx, "#301c39", x, 9.4, 1.55, 2.7);
      oval(ctx, "white", x - 0.32, 8.3, 0.55, 0.75);
    }
    ctx.strokeStyle = "#44213c";
    ctx.lineWidth = 1.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(8, 13);
    ctx.quadraticCurveTo(10, 16.5, 12, 13);
    ctx.stroke();
  }
  return canvas;
}

// 단색 바닥 대신 코트 도안을 평면에 매핑한다. 충돌 범위를 바꾸는 장식물은 없다.
export function courtMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext("2d")!;
  ctx.translate(512, 512);
  ctx.scale(1024 / 22, 1024 / 22);
  const blue = ctx.createLinearGradient(-8, -11, 8, 11);
  blue.addColorStop(0, "#1966ae");
  blue.addColorStop(0.6, "#3644a3");
  blue.addColorStop(1, "#542a96");
  ctx.fillStyle = blue;
  ctx.fillRect(-11, -11, 22, 22);
  for (let x = -11; x < 11; x += 2) {
    for (let y = -11; y < 11; y += 2) {
      ctx.fillStyle = (x + y) % 4 ? "#bfeaff0c" : "#00114c14";
      ctx.beginPath();
      ctx.roundRect(x + 0.03, y + 0.03, 1.94, 1.94, 0.12);
      ctx.fill();
    }
  }
  ctx.strokeStyle = "#baf8ff7a";
  ctx.lineWidth = 0.09;
  ctx.beginPath();
  ctx.roundRect(-10.16, -10.16, 20.32, 20.32, 1.3);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-10.1, 0);
  ctx.lineTo(-3.15, 0);
  ctx.moveTo(3.15, 0);
  ctx.lineTo(10.1, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 3.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([0.14, 0.24]);
  ctx.beginPath();
  ctx.arc(0, 0, 3.52, 0, Math.PI * 2);
  ctx.stroke();
  const ink = "#b0faff55";
  oval(ctx, ink, 0, 0.74, 1.36, 0.97);
  for (const s of [-1, 1]) {
    oval(ctx, ink, s * 0.61, -1.09, 0.44, 0.67, s * 0.18);
    oval(ctx, ink, s * 1.61, -0.28, 0.39, 0.56, s * 0.5);
  }
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = "#c0faff62";
    for (let j = -1; j <= 1; j++) {
      ctx.save();
      ctx.translate(j * 1.4, -9.25);
      ctx.fill(new Path2D("M-.53 -.35 L0 -.02 L.53 -.35 V.04 L0 .38 L-.53 .04 Z"));
      ctx.restore();
    }
  }
  return canvas;
}

export function fallbackCourt(canvas: HTMLCanvasElement, map: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const u = canvas.width / WIDTH;
  ctx.setTransform(u, 0, 0, u * DEPTH, canvas.width / 2, canvas.height / 2 + u * ORIGIN);
  for (const [y, fill] of [[-11.8 + 0.8, "#0c0f3e"], [-11.8, "#5758bb"]] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(-11.8, y, 23.6, 23.6, 1.1);
    ctx.fill();
  }
  ctx.drawImage(map, -11, -11, 22, 22);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    for (let j = -5; j <= 5; j++) {
      ctx.fillStyle = Math.abs(j) === 5 ? "#ffcb49" : i % 2 ? "#fa649f" : "#43eaff";
      ctx.beginPath();
      ctx.roundRect(j * 2 - 0.93, -11.75, 1.86, 0.83, 0.19);
      ctx.fill();
    }
  }
}

// 실제 입체 부품의 중심·크기·회전을 대체 화면에도 그대로 투영한다.
// 크기는 지름 기준이며 +Y는 머리 쪽, +Z는 카메라 쪽이다.
type Shape = "round" | "box" | "point" | "skirt" | "star";
const star = Array.from({ length: 10 }, (_, i) => {
  const radius = i % 2 ? 0.24 : 0.5;
  const a = i * Math.PI / 5;
  return new THREE.Vector2(radius * Math.sin(a), radius * Math.cos(a));
});
type Place = (shape: Shape, color: string, x: number, y: number, z: number,
  width: number, height: number, depth: number, tilt?: number) => void;

function wardrobe(r: Runner, color: string, place: Place) {
  const { clothes, hat, item } = r.style;
  const cream = "#fff5d9";
  const gold = "#ffbd21";
  const pink = "#ff5483";
  const navy = "#244a9b";
  if (clothes === "tee") {
    place("box", color, 0, -0.91, -0.15, 0.99, 0.58, 0.73);
    place("box", cream, 0, -1.12, 0.23, 0.95, 0.09, 0.07);
    place("star", cream, 0, -0.89, 0.27, 0.42, 0.42, 0.07);
  } else if (clothes === "overalls") {
    place("box", cream, 0, -0.83, 0.1, 0.96, 0.36, 0.16);
    place("box", color, 0, -1.07, 0.14, 1.04, 0.44, 0.28);
    for (const s of [-1, 1]) {
      place("box", color, s * 0.3, -0.79, 0.27, 0.16, 0.47, 0.1, s * -0.14);
      place("round", gold, s * 0.28, -0.92, 0.35, 0.145, 0.145, 0.09);
    }
    place("box", navy, 0, -1.08, 0.3, 0.39, 0.23, 0.08);
  } else if (clothes === "dress") {
    place("skirt", color, 0, -0.98, -0.15, 1.5, 0.66, 1.05);
    place("round", cream, 0, -1.28, -0.12, 1.54, 0.13, 1.09);
    for (const s of [-1, 1]) place("round", cream, s * 0.15, -0.84, 0.35, 0.31, 0.22, 0.13, s * 0.35);
    place("round", pink, 0, -0.84, 0.43, 0.16, 0.16, 0.11);
  }
  if (hat === "cap") {
    place("round", color, 0, 0.86, 0.32, 1.04, 0.79, 0.82);
    place("round", cream, 0, 0.94, 0.72, 0.28, 0.28, 0.08);
    place("round", color, 0.11, 0.71, 0.75, 1.23, 0.18, 0.6);
    place("round", navy, 0, 1.26, 0.34, 0.19, 0.12, 0.18);
  } else if (hat === "crown") {
    place("box", gold, 0, 0.84, 0.47, 1.05, 0.32, 0.48);
    for (const s of [-1, 0, 1]) {
      const h = s ? 0.42 : 0.6;
      place("point", gold, s * 0.39, 0.9 + h / 2, 0.49, 0.47, h, 0.36, -s * 0.34);
      place("round", cream, s * 0.46, 0.9 + h, 0.5, 0.14, 0.14, 0.14);
    }
    place("round", "#ee235d", 0, 0.92, 0.73, 0.25, 0.27, 0.12);
  } else if (hat === "party") {
    place("point", color, 0, 1.15, 0.44, 0.9, 0.97, 0.85);
    place("round", cream, 0, 0.82, 0.44, 0.85, 0.18, 0.85);
    place("round", cream, 0, 1.13, 0.44, 0.58, 0.18, 0.58);
    place("round", gold, 0, 1.59, 0.44, 0.3, 0.3, 0.3);
  }
  if (item === "none") return;

  // 오른손이 움직이는 높이와 깊이에 맞춰 손잡이와 끝부분을 함께 움직인다.
  const lift = r.step * 0.15;
  const z = 0.28 + r.step * 0.17;
  if (item === "hammer") {
    place("box", "#b86322", 0.98, -0.5 + lift, z, 0.155, 1.08, 0.155, -0.38);
    place("box", "#ef364a", 1.16, -0.02 + lift, z, 0.82, 0.44, 0.45, -0.38);
    for (const s of [-1, 1]) {
      place("box", gold, 1.16 + s * 0.36, -0.02 - s * 0.145 + lift, z, 0.16, 0.49, 0.5, -0.38);
    }
    place("star", gold, 1.16, -0.02 + lift, z + 0.26, 0.34, 0.34, 0.06, -0.38);
  } else if (item === "flower") {
    place("box", "#2eba5e", 0.99, -0.46 + lift, z, 0.105, 1.04, 0.1, -0.39);
    place("round", "#73ef60", 1.22, -0.48 + lift, z, 0.44, 0.2, 0.17, 0.52);
    for (let i = 0; i < 5; i++) {
      const a = 2 * Math.PI * i / 5;
      place("round", pink, 1.2 + Math.sin(a) * 0.26, lift + Math.cos(a) * 0.26, z, 0.37, 0.4, 0.29);
    }
    place("round", "#ffe140", 1.2, lift, z + 0.17, 0.37, 0.37, 0.2);
  } else {
    place("point", "#f49b44", 1, -0.55 + lift, z, 0.51, 0.92, 0.52, Math.PI - 0.37);
    place("round", cream, 1.15, -0.15 + lift, z, 0.62, 0.35, 0.6);
    place("round", "#ff88af", 1.2, 0.15 + lift, z, 0.51, 0.49, 0.5);
    place("round", "#ff234a", 1.28, 0.39 + lift, z, 0.18, 0.18, 0.2);
  }
  place("round", "#ffe2c9", 0.81, -0.82 + lift, z + 0.08, 0.32, 0.33, 0.31);
}

function flatParts(ctx: CanvasRenderingContext2D): Place {
  return (shape, color, x, y, _z, w, h, _depth, tilt = 0) => {
    ctx.save();
    ctx.translate(x, -y);
    ctx.rotate(-tilt);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (shape === "round") ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * Math.PI);
    else if (shape === "box") ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h) * 0.12);
    else if (shape === "star") {
      for (const p of star) ctx.lineTo(p.x * w, -p.y * h);
    } else {
      const top = shape === "skirt" ? w * 0.25 : 0;
      ctx.moveTo(-top, -h / 2);
      ctx.lineTo(top, -h / 2);
      ctx.lineTo(w / 2, h / 2);
      ctx.lineTo(-w / 2, h / 2);
    }
    ctx.fill();
    ctx.restore();
  };
}

export function fallbackRunner(ctx: CanvasRenderingContext2D, r: Runner) {
  const { color: fur, accent } = OUTFITS[r.style.suit];
  const color = styleColor(r.style);
  const bounce = Math.abs(r.step) * 0.12;
  oval(ctx, "#0a0c4188", 0, 0, 0.88, 0.38);
  ctx.translate(0, -1.05 - bounce);
  ctx.rotate(r.lean);
  if (r.style.suit === "cat" || r.style.suit === "dino") {
    oval(ctx, fur, 0.7, 0.85, 0.5, 0.17, -0.53);
    oval(ctx, r.style.suit === "cat" ? "#fff5d9" : accent, 1.06, 0.6, 0.13, 0.15);
  }
  oval(ctx, color, 0, 0.76, 0.52, 0.57);
  if (r.style.clothes === "basic") oval(ctx, "#fff4d4", 0, 0.86, 0.31, 0.32);
  for (const s of [-1, 1]) {
    oval(ctx, color, 0.6 * s, 0.74 + s * r.step * 0.22, 0.2, 0.31, -s * 0.48);
    oval(ctx, color, 0.29 * s, 1.26 - s * r.step * 0.21, 0.25, 0.23);
    ctx.save();
    ctx.scale(s, 1);
    if (r.style.suit === "cat") {
      ctx.fillStyle = fur;
      ctx.fill(new Path2D("M.17 -.5 L.73 -1.18 L.84 -.24 Z"));
      ctx.fillStyle = accent;
      ctx.fill(new Path2D("M.38 -.55 L.67 -.95 L.72 -.48 Z"));
    } else if (r.style.suit !== "dino") {
      const bunny = r.style.suit === "bunny";
      const x = bunny ? 0.42 : 0.63;
      const y = bunny ? -0.96 : -0.62;
      oval(ctx, fur, x, y, bunny ? 0.22 : 0.34, bunny ? 0.6 : 0.34, 0.19);
      oval(ctx, accent, x, y, bunny ? 0.11 : 0.2, bunny ? 0.46 : 0.2, 0.19);
    }
    ctx.restore();
  }
  if (r.style.suit === "dino") {
    for (let i = 0; i < 4; i++) oval(ctx, accent, 0.89 * Math.sin(i * 0.5), -0.78 * Math.cos(i * 0.5), 0.23, 0.27);
  }
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.roundRect(-0.86, -0.74, 1.72, 1.48, 0.69);
  ctx.fill();
  ctx.drawImage(r.face, -0.64, -0.42, 1.28, 1.01);
  for (const s of [-1, 1]) {
    if (r.style.suit === "cat") {
      for (const y of [-0.08, 0.14]) oval(ctx, "#124b68", s * 0.75, y, 0.095, 0.044);
    } else if (r.style.suit === "dino") {
      oval(ctx, "#364212", s * 0.23, -0.59, 0.06, 0.07);
      for (const x of [0.15, 0.42]) oval(ctx, "#fff5d9", s * x, -0.4, 0.095, 0.12);
    }
  }
  wardrobe(r, color, flatParts(ctx));
}

export function createScene(canvas: HTMLCanvasElement, map: HTMLCanvasElement) {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-WIDTH / 2, WIDTH / 2, HEIGHT / 2, -HEIGHT / 2, 1, 80);
  const target = -ORIGIN / DEPTH;
  camera.position.set(0, 40 * DEPTH, target + 40 * Math.sqrt(1 - DEPTH ** 2));
  camera.lookAt(0, 0, target);
  const sun = new THREE.DirectionalLight(0xfff6e9, 2);
  sun.position.set(-4, 7, 3);
  const rim = new THREE.DirectionalLight(0x9deaff, 1.75);
  rim.position.set(2, 1, -4);
  scene.add(sun, rim, new THREE.HemisphereLight(0xf4f5ff, 0x9282ff, 1.65));

  const rounded = new RoundedBoxGeometry(1, 1, 1, 3, 0.46);
  const slab = new RoundedBoxGeometry(24, 1, 24, 2, 0.39).scale(1 / 24, 1, 1 / 24);
  const block = new RoundedBoxGeometry(1, 1, 1, 1, 0.12);
  const ball = new THREE.SphereGeometry(1, 14, 10);
  const cone = new THREE.ConeGeometry(1, 1, 12);
  const skirt = new THREE.CylinderGeometry(0.25, 0.5, 1, 18);
  const badge = new THREE.ExtrudeGeometry(new THREE.Shape(star), { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
  const plane = new THREE.PlaneGeometry();
  const paint = new THREE.MeshPhongMaterial({ shininess: 22, specular: 0x454054 });
  const shadow = new THREE.MeshBasicMaterial({ color: 0x0d093f, transparent: true, opacity: 0.46, depthWrite: false });
  const surface = new THREE.CanvasTexture(map);
  surface.colorSpace = THREE.SRGBColorSpace;
  const enamel = new THREE.MeshBasicMaterial({ map: surface });
  const court = new THREE.Mesh(plane, enamel);
  court.rotation.x = -Math.PI / 2;
  court.scale.setScalar(22);
  scene.add(court);

  const pose = new THREE.Object3D();
  const parent = new THREE.Object3D();
  const tint = new THREE.Color();
  function batch(shape: THREE.BufferGeometry, capacity: number, material: THREE.Material = paint) {
    const mesh = new THREE.InstancedMesh(shape, material, capacity);
    mesh.count = 0;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  }
  function part(mesh: THREE.InstancedMesh, color: string, x: number, y: number, z: number,
    w: number, h: number, d: number, tilt = 0, swing = 0) {
    pose.position.set(x, y, z);
    pose.rotation.set(swing, 0, tilt);
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count, pose.matrix.premultiply(parent.matrix));
    mesh.setColorAt(mesh.count++, tint.set(color));
  }
  // 코트 밑판과 쿠션, 발광 띠는 정적 인스턴스로 한 번만 배치한다.
  const base = batch(slab, 3);
  part(base, "#231e58", 0, -0.66, 0, 24.15, 0.76, 24.15);
  part(base, "#799eff", 0, -0.39, 0, 24.16, 0.12, 24.16);
  part(base, "#4b4ca1", 0, -0.18, 0, 24, 0.34, 24);
  const edge = batch(block, 96);
  for (let side = 0; side < 4; side++) {
    parent.rotation.y = side * Math.PI / 2;
    parent.updateMatrix();
    for (let j = -5; j <= 5; j++) {
      const color = Math.abs(j) === 5 ? "#ffbf22" : side % 2 ? "#ff5192" : "#23d7ff";
      part(edge, color, 2 * j, 0.27, -11.38, 1.94, 0.66, 0.98);
      part(edge, "#f5ffff", 2 * j, 0.6, -11.38, 1.21, 0.04, 0.15);
    }
    part(edge, "#704bcc", -11.44, 0.38, -11.44, 1.02, 0.82, 1.02);
    part(edge, "#ffed78", -11.44, 0.81, -11.44, 0.64, 0.16, 0.64);
  }

  let capacity = 0;
  let parts: THREE.InstancedMesh[] = [];
  // 부품을 도형별로 묶어 의상 조합 수와 무관하게 드로 호출 수를 유지한다.
  const accessory: Place = (shape, color, x, y, z, w, h, d, tilt) => {
    const [, soft, spikes, , boxes, skirts, stars] = parts;
    if (shape === "round") part(soft, color, x, y, z, w / 2, h / 2, d / 2, tilt);
    else if (shape === "point") part(spikes, color, x, y, z, w / 2, h, d / 2, tilt);
    else part(shape === "star" ? stars : shape === "skirt" ? skirts : boxes, color, x, y, z, w, h, d, tilt);
  };
  const faces = new Map<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>();
  function removeFace(id: string) {
    const face = faces.get(id)!;
    scene.remove(face);
    face.material.map?.dispose();
    face.material.dispose();
    faces.delete(id);
  }
  function drawFace(r: Runner) {
    let mesh = faces.get(r.player.id);
    if (!mesh) {
      const texture = new THREE.CanvasTexture(r.face);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = THREE.NearestFilter;
      mesh = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.45 }));
      mesh.matrixAutoUpdate = false;
      faces.set(r.player.id, mesh);
      scene.add(mesh);
    }
    const texture = mesh.material.map!;
    if (texture.image !== r.face) {
      texture.image = r.face;
      texture.needsUpdate = true;
    }
    mesh.visible = true;
    mesh.matrix.makeScale(1.28, 1.01, 1).setPosition(0, -0.085, 0.67).premultiply(parent.matrix);
    mesh.matrixWorldNeedsUpdate = true;
  }
  function release(batches: THREE.InstancedMesh[]) {
    for (const mesh of batches) {
      scene.remove(mesh);
      mesh.dispose();
    }
  }
  function draw(runners: Runner[]) {
    if (runners.length > capacity) {
      release(parts);
      capacity = Math.max(48, runners.length * 2);
      parts = [
        batch(rounded, capacity), batch(ball, capacity * 40), batch(cone, capacity * 8),
        batch(ball, capacity, shadow), batch(block, capacity * 12), batch(skirt, capacity), batch(badge, capacity * 2),
      ];
    }
    for (const mesh of parts) mesh.count = 0;
    const [hood, soft, spikes, shadows] = parts;
    const size = sizeFor(runners.length);
    for (const face of faces.values()) face.visible = false;
    for (const r of runners) {
      const { color: fur, accent } = OUTFITS[r.style.suit];
      const color = styleColor(r.style);
      const bounce = Math.abs(r.step) * 0.12;
      parent.matrix.identity();
      part(shadows, "#ffffff", r.x, 0.025, r.y, 0.9 * size, 0.02, 0.53 * size);
      // 로컬 +Z는 카메라 쪽. 손발을 반대로 흔들면서 상체만 이동 방향으로 기울인다.
      parent.position.set(r.x, size * (1.5 + bounce), r.y - size * 0.1);
      parent.rotation.set(-Math.asin(DEPTH), r.lean, -r.lean * 0.45);
      parent.scale.setScalar(size);
      parent.updateMatrix();
      part(soft, color, 0, -0.76, -0.39, 0.52, 0.57, 0.48);
      if (r.style.clothes === "basic") part(soft, "#fff5d9", 0, -0.84, 0.015, 0.31, 0.33, 0.15);
      part(hood, fur, 0, 0, 0, 1.77, 1.49, 1.31);
      for (const s of [-1, 1]) {
        const swing = s * r.step;
        part(soft, color, s * 0.59, -0.75 + swing * 0.15, -0.23 + swing * 0.35, 0.205, 0.38, 0.21, s * 0.52, -swing);
        part(soft, color, s * 0.28, -1.18 - swing * 0.16, -0.56 - swing * 0.32, 0.245, 0.34, 0.28, s * 0.14, swing);
        part(soft, "#fff4de", s * 0.28, -1.35 - swing * 0.16, -0.41 - swing * 0.32, 0.24, 0.115, 0.21);
        if (r.style.suit === "cat") {
          part(spikes, color, s * 0.57, 0.8, 0, 0.41, 0.88, 0.36, -s * 0.33);
          part(spikes, accent, s * 0.59, 0.83, 0.175, 0.23, 0.54, 0.2, -s * 0.33);
          for (const y of [-0.14, 0.08]) part(soft, "#124b68", s * 0.74, y, 0.46, 0.14, 0.047, 0.075, s * y, 0);
        } else if (r.style.suit === "bunny") {
          const tilt = -s * 0.2 + r.step * 0.12;
          part(soft, fur, s * 0.43, 0.98, -0.05, 0.24, 0.63, 0.22, tilt);
          part(soft, accent, s * 0.43, 1.01, 0.13, 0.125, 0.46, 0.085, tilt);
        } else if (r.style.suit === "bear") {
          part(soft, fur, s * 0.68, 0.65, 0, 0.355, 0.36, 0.26);
          part(soft, accent, s * 0.68, 0.65, 0.2, 0.21, 0.21, 0.09);
        } else {
          part(soft, "#364212", s * 0.23, 0.58, 0.47, 0.075, 0.085, 0.075);
          for (const x of [0.15, 0.42]) part(soft, "#fffce2", s * x, 0.41, 0.68, 0.1, 0.125, 0.09);
        }
      }
      if (r.style.suit === "dino") {
        for (let i = 0; i < 4; i++) {
          part(soft, accent, 0.87 * Math.sin(i * 0.5), 0.77 * Math.cos(i * 0.5), -0.1, 0.23, 0.27, 0.19, -i * 0.5);
        }
      }
      if (r.style.suit === "cat" || r.style.suit === "dino") {
        part(soft, fur, 0.71, -0.85, -0.61, 0.52, 0.16, 0.16, 0.52);
        part(soft, r.style.suit === "cat" ? "#fff5d9" : accent, 1.08, -0.61, -0.61, 0.145, 0.18, 0.15, -0.44);
      }
      wardrobe(r, color, accessory);
      drawFace(r);
    }
    for (const [id, face] of faces) if (!face.visible) removeFace(id);
    for (const mesh of parts) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    renderer.render(scene, camera);
  }
  return {
    draw,
    resize: (w: number, h: number) => renderer.setSize(w, h, false),
    dispose() {
      for (const id of faces.keys()) removeFace(id);
      release([...parts, edge, base]);
      for (const item of [rounded, slab, block, ball, cone, skirt, badge, plane, shadow, paint, surface, enamel, renderer]) item.dispose();
    },
  };
}
