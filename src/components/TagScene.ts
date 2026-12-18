import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { AVATAR_PALETTE, AVATAR_SIZE, styleColor, type AvatarBase, type Style } from "@/game/avatar";
import type { TagFrame } from "@/game/tag";
import { animal, wardrobe, type Place } from "./TagCostume";

export type Look = { avatar: string | null; avatarBase: AvatarBase };
export type Runner = {
  player: TagFrame["players"][number];
  x: number;
  y: number;
  lean: number;
  step: number;
  stride: number;
  prints: {x:number; y:number; angle:number; at:number}[];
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
export const sizeFor = (count: number, personal: boolean) => personal ? 1.24 : count <= 8 ? 0.88 : count <= 18 ? 0.68 : count <= 32 ? 0.48 : count <= 60 ? 0.4 : 0.32;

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

const star = Array.from({ length: 10 }, (_, i) => {
  const radius = i % 2 ? 0.24 : 0.5;
  const a = i * Math.PI / 5;
  return new THREE.Vector2(radius * Math.sin(a), radius * Math.cos(a));
});
function flatParts(ctx: CanvasRenderingContext2D, face: HTMLCanvasElement): Place {
  return (shape, color, x, y, _z, w, h, _depth, tilt = 0) => {
    ctx.save();
    ctx.translate(x, -y);
    ctx.rotate(-tilt);
    ctx.fillStyle = color;
    ctx.beginPath();
    if (shape === "hood") {
      ctx.roundRect(-w / 2, -h / 2, w, h, 0.69);
      ctx.fill();
      ctx.drawImage(face, -0.64, -0.42, 1.28, 1.01);
      ctx.restore();
      return;
    }
    if (shape === "ring") {
      ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * Math.PI);
      ctx.moveTo(w * 0.28, 0);
      ctx.ellipse(0, 0, w * 0.28, h * 0.28, 0, 0, 2 * Math.PI, true);
    } else if (shape === "round") ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 2 * Math.PI);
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
  const color = styleColor(r.style);
  const bounce = Math.abs(r.step) * 0.2;
  oval(ctx, "#0a0c4188", 0, 0, 0.88, 0.38);
  ctx.translate(0, -1.05 - bounce);
  ctx.rotate(r.lean);
  oval(ctx, color, 0, 0.76, 0.52, 0.57);
  if (r.style.clothes === "basic") oval(ctx, "#fff4d4", 0, 0.86, 0.31, 0.32);
  for (const s of [-1, 1]) {
    oval(ctx, color, 0.6 * s, 0.74 + s * r.step * 0.22, 0.2, 0.31, -s * 0.48);
    oval(ctx, color, 0.29 * s, 1.26 - s * r.step * 0.21, 0.25, 0.23);
  }
  const place = flatParts(ctx, r.face);
  animal(r.style.suit, r.step, place);
  wardrobe(r.style, color, r.step, place);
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
  const ring = new THREE.TorusGeometry(0.39, 0.11, 8, 24);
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
    const [hood, soft, spikes, , boxes, skirts, stars, rings] = parts;
    if (shape === "round") part(soft, color, x, y, z, w / 2, h / 2, d / 2, tilt);
    else if (shape === "point") part(spikes, color, x, y, z, w / 2, h, d / 2, tilt);
    else if (shape === "hood") part(hood, color, x, y, z, w, h, d, tilt);
    else if (shape === "ring") part(rings, color, x, y, z, w, h, d, tilt);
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
  function draw(runners: Runner[], zoom: number, x: number, y: number) {
    for (const surface of [court, base, edge]) {
      surface.position.set(-x, 0, -y);
      surface.scale.x = zoom * (surface === court ? 22 : 1);
      if (surface === court) surface.scale.y = 22 * zoom;
      else surface.scale.z = zoom;
    }
    if (runners.length > capacity) {
      release(parts);
      capacity = Math.max(48, runners.length * 2);
      // 한 명이 쓸 수 있는 최대 부품 수에는 동물과 옷, 모자, 손 소품을 모두 포함한다.
      parts = [
        batch(rounded, capacity), batch(ball, capacity * 48), batch(cone, capacity * 16),
        batch(ball, capacity, shadow), batch(block, capacity * 18), batch(skirt, capacity * 4),
        batch(badge, capacity * 4), batch(ring, capacity * 3),
      ];
    }
    for (const mesh of parts) mesh.count = 0;
    const [, soft, , shadows] = parts;
    const size = sizeFor(runners.length, zoom > 1);
    for (const face of faces.values()) face.visible = false;
    for (const r of runners) {
      const color = styleColor(r.style);
      const bounce = Math.abs(r.step) * 0.2;
      parent.matrix.identity();
      part(shadows, "#ffffff", r.x, 0.025, r.y, 0.9 * size, 0.02, 0.53 * size);
      // 로컬 +Z는 카메라 쪽. 손발을 반대로 흔들면서 상체만 이동 방향으로 기울인다.
      parent.position.set(r.x, size * (1.5 + bounce), r.y - size * 0.1);
      parent.rotation.set(-Math.asin(DEPTH), r.lean, -r.lean * 0.45);
      parent.scale.setScalar(size);
      parent.updateMatrix();
      part(soft, color, 0, -0.76, -0.39, 0.52, 0.57, 0.48);
      if (r.style.clothes === "basic") part(soft, "#fff5d9", 0, -0.84, 0.015, 0.31, 0.33, 0.15);
      for (const s of [-1, 1]) {
        const swing = s * r.step;
        part(soft, color, s * 0.59, -0.75 + swing * 0.15, -0.23 + swing * 0.35, 0.205, 0.38, 0.21, s * 0.52, -swing);
        part(soft, color, s * 0.28, -1.18 - swing * 0.24, -0.56 - swing * 0.45, 0.245, 0.34, 0.28, s * 0.14, swing);
        part(soft, "#fff4de", s * 0.28, -1.35 - swing * 0.24, -0.41 - swing * 0.45, 0.24, 0.115, 0.21);
      }
      animal(r.style.suit, r.step, accessory);
      wardrobe(r.style, color, r.step, accessory);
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
      for (const item of [rounded, slab, block, ball, cone, skirt, badge, ring, plane, shadow, paint, surface, enamel, renderer]) item.dispose();
    },
  };
}
