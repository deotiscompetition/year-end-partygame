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
  yaw: number;
  lean: number;
  gait?: number;
  step: number;
  stride: number;
  prints: {x:number; y:number; angle:number; at:number}[];
  base?: AvatarBase;
  style: Style;
  avatar: string | null;
  face: HTMLCanvasElement;
};
export type TrackRunner = Omit<Runner, "player"> & { player: { id: string } };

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

export function fallbackRunner(ctx: CanvasRenderingContext2D, r: TrackRunner) {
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

  const hoodRadius = 0.46;
  const rounded = new RoundedBoxGeometry(1, 1, 1, 3, hoodRadius);
  // 옆에서 보아도 그림 가장자리가 뜨지 않도록 후드의 둥근 앞면에 맞춘다.
  const faceSurface = new THREE.PlaneGeometry(1.28, 1.01, 16, 14).translate(0, -0.085, 0);
  const vertices = faceSurface.attributes.position;
  const flat = 0.5 - hoodRadius;
  for (let i = 0; i < vertices.count; i++) {
    const dx = Math.max(0, Math.abs(vertices.getX(i)) / 1.77 - flat);
    const dy = Math.max(0, Math.abs(vertices.getY(i)) / 1.49 - flat);
    const depth = Math.sqrt(Math.max(0, hoodRadius ** 2 - dx ** 2 - dy ** 2));
    vertices.setZ(i, 1.31 * (flat + depth) + 0.012);
  }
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
    return Object.assign(mesh, { colors: [] as string[], colorsChanged: false });
  }
  type Batch = ReturnType<typeof batch>;
  function part(mesh: Batch, color: string, x: number, y: number, z: number,
    w: number, h: number, d: number, tilt = 0, swing = 0) {
    pose.position.set(x, y, z);
    pose.rotation.set(swing, 0, tilt);
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    const index = mesh.count++;
    mesh.setMatrixAt(index, pose.matrix.premultiply(parent.matrix));
    // 보이는 참가자나 의상 순서가 달라질 때만 해당 슬롯의 색을 다시 변환한다.
    if (mesh.colors[index] !== color) {
      mesh.colors[index] = color;
      mesh.setColorAt(index, tint.set(color));
      mesh.colorsChanged = true;
    }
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
  let parts: Batch[] = [];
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
  function drawFace(r: TrackRunner) {
    let mesh = faces.get(r.player.id);
    if (!mesh) {
      const texture = new THREE.CanvasTexture(r.face);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.magFilter = THREE.NearestFilter;
      mesh = new THREE.Mesh(faceSurface, new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.45 }));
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
    mesh.matrix.copy(parent.matrix);
    mesh.matrixWorldNeedsUpdate = true;
  }
  function release(batches: THREE.InstancedMesh[]) {
    for (const mesh of batches) {
      scene.remove(mesh);
      mesh.dispose();
    }
  }
  function uploadUsed(attribute: THREE.InstancedBufferAttribute, count: number) {
    // 최초 버퍼 생성 후 남은 범위까지 지우고 이번 프레임에서 쓰는 성분만 전송한다.
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, count * attribute.itemSize);
    attribute.needsUpdate = true;
  }
  function draw(runners: TrackRunner[], zoom: number, x: number, y: number, track?: {width:number;height:number;size:number}) {
    if (track) {
      court.visible = base.visible = edge.visible = false;
      if (camera.right !== track.width / 2 || camera.top !== track.height / 2) {
        camera.left = -track.width / 2;
        camera.right = track.width / 2;
        camera.top = track.height / 2;
        camera.bottom = -track.height / 2;
        camera.updateProjectionMatrix();
      }
    }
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
      for (const mesh of parts) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    for (const mesh of parts) mesh.count = 0;
    const [, soft, , shadows] = parts;
    const size = track?.size ?? sizeFor(runners.length, zoom > 1);
    for (const face of faces.values()) face.visible = false;
    for (const r of runners) {
      const color = styleColor(r.style);
      // step은 보폭이 반영된 sin(stride). 발자국이 찍히는 반 주기마다 지지발을 바꾼다.
      const reach = r.gait === undefined ? r.step : Math.cos(r.stride) * r.gait;
      const bounce = r.step * r.step * 0.11;
      parent.matrix.identity();
      part(shadows, "#ffffff", r.x, 0.025, r.y, 0.9 * size, 0.02, 0.53 * size);
      // 발은 지면의 +Z에서 진행 방향으로 돌린다. 디딘 발은 상체 반동과 분리한다.
      parent.position.set(r.x, 0, r.y);
      parent.rotation.set(0, r.yaw, 0);
      parent.scale.setScalar(size);
      parent.updateMatrix();
      for (const s of [-1, 1]) {
        const forward = -s * reach;
        const lift = Math.max(0, s * r.step) ** 2;
        const foot = s * (0.28 - lift * 0.04);
        part(soft, color, foot, 0.36 + lift * 0.13, forward * 0.22,
          0.235, 0.36, 0.245, s * 0.09, -forward * 0.65);
        part(soft, "#fff4de", foot, 0.125 + lift * 0.24, 0.085 + forward * 0.39,
          0.24, 0.12, 0.285, 0, lift * 0.36);
      }
      // 화면 좌우 기울기와 진행 방향을 분리하고, 후드와 모든 장식은 같은 축으로 회전한다.
      const lean = r.lean + r.step * 0.035;
      parent.position.set(r.x + size * lean, size * (1.68 + bounce), r.y - size * 0.26);
      parent.rotation.set(-0.3, r.yaw, -lean, "ZXY");
      parent.rotateX(-0.32);
      parent.updateMatrix();
      part(soft, color, 0, -0.76, -0.39, 0.52, 0.57, 0.48);
      if (r.style.clothes === "basic") part(soft, "#fff5d9", 0, -0.84, 0.015, 0.31, 0.33, 0.15);
      for (const s of [-1, 1]) {
        const swing = s * reach;
        if (s === 1 && r.style.item !== "none") {
          // 소품 손잡이까지 소매가 이어지도록 손과 같은 위상으로 움직인다.
          part(soft, color, 0.64, -0.74 + swing * 0.08, 0.005 + swing * 0.09,
            0.2, 0.43, 0.21, 0.42, -1.23 - swing * 0.23);
        } else {
          part(soft, color, s * 0.59, -0.78 + swing ** 2 * 0.09, -0.23 + swing * 0.27,
            0.205, 0.38, 0.21, s * 0.47, -swing * 0.86);
        }
      }
      animal(r.style.suit, r.step, accessory);
      wardrobe(r.style, color, reach, accessory);
      drawFace(r);
    }
    for (const [id, face] of faces) if (!face.visible) removeFace(id);
    for (const mesh of parts) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      uploadUsed(mesh.instanceMatrix, mesh.count);
      if (mesh.colorsChanged && mesh.instanceColor) {
        uploadUsed(mesh.instanceColor, mesh.count);
        mesh.colorsChanged = false;
      }
    }
    renderer.render(scene, camera);
  }
  return {
    draw,
    resize: (w: number, h: number) => renderer.setSize(w, h, false),
    dispose() {
      for (const id of faces.keys()) removeFace(id);
      release([...parts, edge, base]);
      for (const item of [rounded, faceSurface, slab, block, ball, cone, skirt, badge, ring, plane, shadow, paint, surface, enamel, renderer]) item.dispose();
    },
  };
}
