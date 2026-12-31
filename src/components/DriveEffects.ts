import * as T from "three";
import type { RaceWeather } from "@/game/drive";

// 좌우 뒷바퀴마다 마지막 접지점을 기억한다. 차량이 시야 밖으로 나가면 연결을 끊는다.
export function wheelTrail() {
  return { at: -Infinity, left: new T.Vector3(), right: new T.Vector3() };
}

// 네 꼭짓점의 색과 알파를 각각 지정해 불꽃 끝과 노면 자국을 가늘게 흩어지게 한다.
function quads(count: number, map: T.Texture | null) {
  const geometry = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(count * 12), 3).setUsage(T.DynamicDrawUsage);
  const rgba = new T.BufferAttribute(new Float32Array(count * 16), 4).setUsage(T.DynamicDrawUsage);
  const uv = new Float32Array(count * 8);
  const indices = new Uint16Array(count * 6);
  for (let i = 0; i < count; i++) {
    const n = i * 4;
    indices.set([n, n + 1, n + 2, n + 2, n + 1, n + 3], i * 6);
    uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
  }
  geometry.setIndex(new T.BufferAttribute(indices, 1));
  geometry.setAttribute("position", xyz);
  geometry.setAttribute("color", rgba);
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  const material = new T.MeshBasicMaterial({
    map, vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false,
  });
  material.forceSinglePass = true;
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  let used = 0;
  function edge(center: T.Vector3, axis: T.Vector3, half: number, color: T.Color, alpha: number) {
    for (let side = -1; side <= 1; side += 2) {
      xyz.setXYZ(used, center.x + side * axis.x * half, center.y + side * axis.y * half, center.z + side * axis.z * half);
      rgba.setXYZW(used++, color.r, color.g, color.b, alpha);
    }
  }
  function flush() {
    mesh.visible = used > 0;
    if (used) {
      geometry.setDrawRange(0, used * 1.5);
      xyz.needsUpdate = rgba.needsUpdate = true;
      used = 0;
    }
  }
  return { mesh, edge, flush, dispose() {
    mesh.removeFromParent();
    geometry.dispose();
    material.dispose();
    map?.dispose();
  } };
}

function mistTexture() {
  const pixels = new Uint8Array(32 * 32 * 4).fill(255);
  for (let i = 0; i < 32 * 32; i++) {
    const radius = Math.hypot(i % 32 - 15.5, Math.floor(i / 32) - 15.5) / 16;
    pixels[i * 4 + 3] = 255 * (1 - T.MathUtils.smoothstep(radius, .08, 1));
  }
  const texture = new T.DataTexture(pixels, 32, 32);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function driveEffects(scene: T.Scene, weather: RaceWeather) {
  // 차가 많아도 도로 흔적·불꽃 한 번, 반투명 연무 한 번만 그린다.
  const pool = Array.from({ length: 256 }, () => ({
    kind: "mark" as "mark" | "mist" | "spark" | "boost",
    start: -Infinity, life: 0, amount: 0, origin: new T.Vector3(), vector: new T.Vector3(),
  }));
  const streaks = quads(pool.length, null), haze = quads(pool.length, mistTexture());
  scene.add(streaks.mesh, haze.mesh);
  haze.mesh.renderOrder = 1;
  const rubber = new T.Color(weather === "snow" ? 0x6482a4 : 0x101328);
  const mist = new T.Color(weather === "rain" ? 0xb4eaff : weather === "snow" ? 0xffffff : 0xe2e8f8);
  const fire = new T.Color(0xff8a14), plasma = new T.Color(0x25c9ff), hot = new T.Color(0xfffcd2);
  const right = new T.Vector3(), up = new T.Vector3(), axis = new T.Vector3();
  const a = new T.Vector3(), b = new T.Vector3(), point = new T.Vector3();
  // 도로가 매 프레임 카메라 기준으로 이동해도 자국은 실제 접지 위치에 남긴다.
  const origin = new T.Vector3();
  let now = 0, index = 0, reduced = false;
  function begin(time: number, x: number, y: number, z: number, limitMotion: boolean) {
    now = time;
    origin.set(x, y, z);
    if (limitMotion && !reduced) for (const p of pool) p.start = -Infinity;
    reduced = limitMotion;
  }
  function spawn(kind: typeof pool[number]["kind"], duration: number, amount: number) {
    const p = pool[index++ % pool.length];
    p.kind = kind;
    p.start = now;
    p.life = duration;
    p.amount = amount;
    p.origin.copy(point);
    return p.vector;
  }
  function emit(root: T.Object3D, trail: ReturnType<typeof wheelTrail>, slide: number, boost: boolean) {
    const intensity = Math.abs(slide);
    const age = now - trail.at;
    if (reduced || (!boost && intensity < .12)) { trail.at = -Infinity; return; }
    if (age < 28) return;
    root.updateMatrix();
    for (let side = -1; side <= 1; side += 2) {
      const last = side < 0 ? trail.left : trail.right;
      const scatter = Math.random();
      point.set(side * .85, .027, .85).applyMatrix4(root.matrix).add(origin);
      if (intensity >= .12) {
        if (age < 110 && point.distanceToSquared(last) < 16) {
          spawn("mark", 820, intensity).subVectors(last, point);
        }
        spawn("mist", 410 + scatter * 160, intensity).set(side * 1.5 - slide * 2, .7 + scatter * .9, .3);
        if (weather === "sun" || scatter > .42) {
          spawn("spark", 170 + scatter * 95, intensity).set(side * (1.8 + scatter * 2.8) - slide, 1.7 + scatter * 2, 3 + scatter * 4);
        }
      }
      last.copy(point);
      if (boost) {
        point.set(side * .405, .355, 1.76).applyMatrix4(root.matrix).add(origin);
        spawn("boost", 116 + scatter * 48, 1).set(side * (.3 + scatter), .35 + scatter * .8, 1.6);
      }
    }
    trail.at = now;
  }
  function draw(camera: T.Camera) {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    if (!reduced) for (const p of pool) {
      const age = now - p.start;
      if (age >= p.life) continue;
      const f = age / p.life, t = age * .001, opacity = p.amount * (1 - f);
      a.subVectors(p.origin, origin);
      if (p.kind === "mark") {
        b.copy(a).add(p.vector);
        axis.set(p.vector.z, 0, -p.vector.x).normalize();
        streaks.edge(a, axis, .13, rubber, opacity * .68);
        streaks.edge(b, axis, .13, rubber, opacity * .68);
      } else if (p.kind === "mist") {
        const r = .18 + .7 * f;
        a.addScaledVector(p.vector, t);
        b.copy(a).addScaledVector(up, r);
        a.addScaledVector(up, -r);
        haze.edge(a, right, r, mist, opacity * .48);
        haze.edge(b, right, r, mist, opacity * .48);
      } else {
        const boost = p.kind === "boost";
        a.addScaledVector(p.vector, t);
        if (!boost) a.y -= 8 * t * t;
        b.copy(a).addScaledVector(p.vector, .039);
        b.z += boost ? .86 : .13;
        if (!boost) b.y -= .62 * t;
        streaks.edge(a, up, boost ? .059 : .032, hot, opacity);
        streaks.edge(b, up, .007, boost ? plasma : fire, opacity * .6);
      }
    }
    streaks.flush();
    haze.flush();
  }
  return { begin, emit, draw, dispose() { streaks.dispose(); haze.dispose(); } };
}
