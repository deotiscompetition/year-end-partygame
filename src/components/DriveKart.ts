import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { decodeStyle, styleColor } from "@/game/avatar";
import { animal, wardrobe, type Place } from "./TagCostume";
import { faceCanvas, type Look } from "./TagScene";

const PI = Math.PI;
const sides = [-1, 1];
const carbon = "#191d32", ink = "#090c1b", steel = "#8498b6", pearl = "#fff6dc", gold = "#ffbd37";
const radius = 0.36;
const exhaustX = 0.405, exhaustY = 0.355;

// 색을 정점에 구워 차체·램프·바퀴·운전자별로 한 번씩 그린다.
class Parts {
  private pieces: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape;
    g.deleteAttribute("uv");
    g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z);
    const rgb = new THREE.Color(color);
    const data = new Float32Array(g.getAttribute("position").count * 3);
    for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i);
    g.setAttribute("color", new THREE.BufferAttribute(data, 3));
    this.pieces.push(g);
  }

  box(color: string, x: number, y: number, z: number, w: number, h: number, d: number,
    bevel = 0, rx = 0, ry = 0, rz = 0) {
    const shape = bevel ? new RoundedBoxGeometry(w, h, d, bevel > 0.09 ? 2 : 1, bevel) : new THREE.BoxGeometry(w, h, d);
    this.add(shape, color, x, y, z, rx, ry, rz);
  }

  merge() {
    const geometry = mergeGeometries(this.pieces);
    this.pieces.length = 0;
    return geometry;
  }
}

// 바깥쪽이 +X인 한 바퀴를 만들어 좌우로 돌려 쓴다. 둥근 숄더에서 림 안쪽까지 연결한다.
function makeWheel(paint: string) {
  const wheel = new Parts();
  const profile = [
    [0, -0.19], [0.29, -0.19], [0.335, -0.175], [0.355, -0.14],
    [radius, -0.1], [radius, 0.1], [0.355, 0.14], [0.335, 0.175], [0.29, 0.19], [0, 0.19],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  wheel.add(new THREE.LatheGeometry(profile, 32), "#202033", 0, 0, 0, 0, 0, -PI / 2);
  for (let i = 0; i < 16; i++) {
    const a = i * PI / 8;
    wheel.box(ink, 0, 0.357 * Math.cos(a), 0.357 * Math.sin(a), 0.265, 0.006, 0.024, 0, a);
  }
  wheel.add(new THREE.TorusGeometry(0.245, 0.024, 6, 28), steel, 0.192, 0, 0, 0, PI / 2);
  wheel.add(new THREE.TorusGeometry(0.207, 0.012, 6, 28), paint, 0.199, 0, 0, 0, PI / 2);
  for (let i = 0; i < 5; i++) {
    const a = i * 2 * PI / 5;
    wheel.box("#dbe8fb", 0.2, Math.cos(a) * 0.134, Math.sin(a) * 0.134, 0.034, 0.192, 0.047, 0, a + 0.25);
  }
  wheel.add(new THREE.CylinderGeometry(0.079, 0.079, 0.05, 12), carbon, 0.21, 0, 0, 0, 0, PI / 2);
  wheel.add(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 6), gold, 0.232, 0, 0, 0, 0, PI / 2);
  return wheel.merge();
}

function makeKit(main: boolean) {
  const body = new Parts(), lights = new Parts(), fire = new Parts();
  const paint = main ? "#ef1933" : "#1679ff";
  const highlight = main ? "#ff493b" : "#29bdff";
  const shade = main ? "#99132b" : "#143ca0";

  // 낮은 노즈와 양쪽 사이드포드, 버킷 시트
  body.box(carbon, 0, 0.27, 0, 1.38, 0.24, 2.49, 0.11);
  body.box(paint, 0, 0.49, -0.12, 1.27, 0.48, 2.37, 0.19);
  body.box(carbon, 0, 0.245, -1.246, 1.82, 0.115, 0.31, 0.056);
  body.box(paint, 0, 0.395, -1.23, 1.78, 0.24, 0.29, 0.105);
  body.box(paint, 0, 0.655, -0.837, 1.15, 0.34, 0.965, 0.166, -0.24);
  body.box(carbon, 0, 0.75, 0, 1.14, 0.27, 1.24, 0.132);
  body.box("#303651", 0, 0.948, 0.384, 0.83, 0.48, 0.222, 0.105, 0.17);
  for (let i = 0; i < 3; i++) {
    body.box(ink, 0, 0.975 + i * 0.057, 0.5 + i * 0.009, 0.36 - i * 0.04, 0.029, 0.029, 0, 0.17);
  }
  body.add(new THREE.TorusGeometry(0.256, 0.036, 6, 22), ink, 0, 1.05, -0.495, -0.7);
  body.box(steel, 0, 0.998, -0.5, 0.45, 0.055, 0.064, 0.02);
  body.box(carbon, 0, 0.913, -0.56, 0.095, 0.32, 0.09, 0.025, 0.47);

  // 뒤 범퍼와 램프 하우징, 디퓨저
  body.box(shade, 0, 0.45, 0.977, 1.46, 0.43, 0.55, 0.14);
  body.box(paint, 0, 0.674, 0.936, 1.79, 0.4, 0.612, 0.152);
  body.box(carbon, 0, 0.624, 1.208, 1.596, 0.248, 0.14, 0.067);
  body.box(ink, 0, 0.325, 1.197, 1.35, 0.257, 0.247, 0.105);
  body.box(carbon, 0, 0.193, 1.2, 1.36, 0.079, 0.301, 0.035);
  for (let i = -2; i <= 2; i++) body.box("#424c67", i * 0.094, 0.267, 1.325, 0.035, 0.178, 0.107, 0, 0.25);

  // 스포일러 양쪽 끝판과 두 줄의 레이싱 스트라이프
  body.box(carbon, 0, 1.019, 1.052, 1.92, 0.094, 0.356, 0.044, -0.1);
  body.box(paint, 0, 1.07, 1.057, 1.96, 0.083, 0.35, 0.038, -0.1);
  for (const s of sides) {
    body.box(shade, s * 0.369, 0.952, 0.36, 0.14, 0.494, 0.265, 0.067, 0.17);
    body.box(pearl, s * 0.122, 0.824, -0.878, 0.142, 0.014, 0.641, 0, -0.24);
    lights.box("#dcfaff", s * 0.596, 0.431, -1.372, 0.38, 0.068, 0.032, 0.015, 0, 0, -s * 0.1);
    body.box(shade, s * 0.742, 0.368, 0, 0.48, 0.27, 0.92, 0.118);
    body.box(paint, s * 0.745, 0.548, 0, 0.493, 0.423, 0.914, 0.156, -0.12);
    body.box(ink, s * 0.985, 0.538, 0, 0.036, 0.18, 0.51, 0.018, -0.15);
    body.box(pearl, s * 0.982, 0.421, 0, 0.036, 0.047, 0.626, 0.018, -0.12);
    body.box(highlight, s * 0.741, 0.728, 0.677, 0.385, 0.29, 0.765, 0.139, -0.095);
    body.box(carbon, s * 0.482, 0.903, 1.026, 0.082, 0.287, 0.169, 0.021, 0.31);
    body.box(shade, s * 0.961, 1.076, 1.064, 0.097, 0.207, 0.44, 0.046, -0.16);
    body.box(pearl, s * 0.122, 1.113, 1.052, 0.142, 0.011, 0.283, 0, -0.1);
    body.box(pearl, s * 0.122, 0.875, 0.898, 0.142, 0.008, 0.352);
    body.box(gold, s * 0.885, 1.116, 1.065, 0.039, 0.012, 0.279, 0, -0.1);
    body.box(gold, s * 0.062, 0.63, 1.287, 0.144, 0.056, 0.036, 0.013, 0, 0, s * 0.48);
    for (let i = 0; i < 3; i++) {
      const x = s * (0.317 + i * 0.162), y = 0.616 + i * 0.011;
      lights.box("#ff153e", x, y, 1.282, 0.132, 0.146, 0.035, 0.017, 0, 0, -s * 0.29);
      lights.box("#ffbd99", x, y + 0.013, 1.301, 0.082, 0.06, 0.011, 0, 0, 0, -s * 0.29);
    }
    const x = s * exhaustX;
    body.add(new THREE.CylinderGeometry(0.151, 0.163, 0.18, 20), steel, x, exhaustY, 1.308, PI / 2);
    body.add(new THREE.CylinderGeometry(0.119, 0.119, 0.016, 20), ink, x, exhaustY, 1.4, PI / 2);
    body.add(new THREE.TorusGeometry(0.136, 0.018, 6, 20), "#e0eeff", x, exhaustY, 1.396);
    fire.add(new THREE.ConeGeometry(0.118, 0.86, 14), "#007dff", x, 0, 0.43, PI / 2);
    fire.add(new THREE.ConeGeometry(0.096, 0.55, 14), "#38faff", x, 0, 0.275, PI / 2);
    fire.add(new THREE.ConeGeometry(0.072, 0.32, 12), "#fffddf", x, 0, 0.16, PI / 2);
  }
  lights.box("#ff3746", 0, 1.053, 1.239, 0.51, 0.033, 0.018);
  return { users: 0, body: body.merge(), lights: lights.merge(), wheel: makeWheel(paint), fire: fire.merge() };
}

const kits = new Map<boolean, ReturnType<typeof makeKit>>();
function retainKit(main: boolean) {
  const kit = kits.get(main) ?? makeKit(main);
  kits.set(main, kit);
  kit.users++;
  return kit;
}

function releaseKit(main: boolean, kit: ReturnType<typeof makeKit>) {
  if (--kit.users) return;
  kits.delete(main);
  for (const geometry of [kit.body, kit.lights, kit.wheel, kit.fire]) geometry.dispose();
}

const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.24 : 0.5;
  return new THREE.Vector2(r * Math.sin(i * PI / 5), r * Math.cos(i * PI / 5));
}));

function makeDriver(look: Look | undefined) {
  const style = decodeStyle(look?.avatarBase);
  const color = styleColor(style);
  const driver = new Parts();
  const place: Place = (shape, fill, x, y, z, w, h, d, tilt = 0) => {
    let g: THREE.BufferGeometry;
    switch (shape) {
      case "round": g = new THREE.SphereGeometry(0.5, 12, 8); break;
      case "hood": g = new RoundedBoxGeometry(1, 1, 1, 3, 0.46); break;
      case "box": g = new RoundedBoxGeometry(1, 1, 1, 1, 0.12); break;
      case "point": g = new THREE.ConeGeometry(0.5, 1, 12); break;
      case "skirt": g = new THREE.CylinderGeometry(0.25, 0.5, 1, 16); break;
      case "ring": g = new THREE.TorusGeometry(0.39, 0.11, 6, 18); break;
      case "star": g = new THREE.ExtrudeGeometry(star, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5); break;
    }
    driver.add(g.scale(w, h, d), fill, x, y, z, 0, 0, tilt);
  };
  place("round", color, 0, -0.84, -0.22, 1.05, 1.08, 0.91);
  if (style.clothes === "basic") place("round", pearl, 0, -0.9, 0.15, 0.64, 0.61, 0.32);
  for (const s of sides) {
    const holding = s === 1 && style.item !== "none";
    driver.add(new THREE.SphereGeometry(1, 12, 8).scale(0.204, 0.49, 0.21), color,
      s * 0.56, -0.87, holding ? 0.03 : 0.32, -1.32, 0, s * (holding ? 0.51 : 0.11));
    if (!holding) place("round", "#ffe2c9", s * 0.49, -0.91, 0.78, 0.36, 0.36, 0.36);
  }
  animal(style.suit, 0, place);
  wardrobe(style, color, 0, place);
  // 후방 시점에서 보이는 후드의 작은 레이싱 패치
  place("round", pearl, 0, -0.1, -0.636, 0.61, 0.49, 0.09);
  place("round", carbon, 0, -0.1, -0.654, 0.53, 0.41, 0.085);
  place("star", gold, 0, -0.09, -0.7, 0.34, 0.34, 0.037);
  return driver.merge();
}

function makeFace(avatar: string | null) {
  const texture = new THREE.CanvasTexture(faceCanvas(avatar));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  const surface = new THREE.PlaneGeometry(1.28, 1.01, 14, 12).translate(0, -0.085, 0);
  const p = surface.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const dx = Math.max(0, Math.abs(p.getX(i)) / 1.77 - 0.04);
    const dy = Math.max(0, Math.abs(p.getY(i)) / 1.49 - 0.04);
    p.setZ(i, 1.31 * (0.04 + Math.sqrt(Math.max(0, 0.46 ** 2 - dx ** 2 - dy ** 2))) + 0.012);
  }
  return new THREE.Mesh(surface, new THREE.MeshBasicMaterial({ map: texture, alphaTest: 0.45 }));
}

// 의상만 같은 선수는 정점 데이터를 공유한다. 얼굴 그림과 동작은 각자 유지한다.
const drivers = new Map<Look["avatarBase"] | undefined, { geometry: THREE.BufferGeometry; users: number }>();
function createDriver(look: Look | undefined, material: THREE.Material) {
  const base = look?.avatarBase;
  const kit = drivers.get(base) ?? { geometry: makeDriver(look), users: 0 };
  drivers.set(base, kit);
  kit.users++;
  const mesh = new THREE.Mesh(kit.geometry, material);
  const face = typeof document === "undefined" ? null : makeFace(look?.avatar ?? null);
  if (face) mesh.add(face);
  function dispose() {
    face?.geometry.dispose();
    face?.material.map?.dispose();
    face?.material.dispose();
    if (--kit.users === 0) {
      drivers.delete(base);
      kit.geometry.dispose();
    }
  }
  return { mesh, dispose };
}

export function createKart(look: Look | undefined, main: boolean) {
  const root = new THREE.Group();
  const kit = retainKit(main);
  let alternate: typeof kit | undefined;
  const enamel = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 58, specular: 0x686477 });
  const matte = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 18, specular: 0x302b38 });
  const led = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const jet = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
  });
  const chassis = new THREE.Mesh(kit.body, enamel);
  const lamps = new THREE.Mesh(kit.lights, led);
  const flame = new THREE.Mesh(kit.fire, jet);
  flame.position.set(0, exhaustY, 1.41);
  const rider = createDriver(look, matte);
  const driver = rider.mesh;
  driver.scale.setScalar(0.51);
  chassis.add(driver, lamps, flame);
  const wheels = new THREE.InstancedMesh(kit.wheel, matte, 4);
  wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const wheel = new THREE.Object3D();
  root.add(chassis, wheels);

  // 선두 교체 때 운전자와 바퀴 인스턴스를 유지하고 공유 도색만 바꾼다.
  function setMain(primary: boolean) {
    const next = primary === main ? kit : (alternate ??= retainKit(!main));
    chassis.geometry = next.body;
    lamps.geometry = next.lights;
    flame.geometry = next.fire;
    wheels.geometry = next.wheel;
  }

  function update(distance: number, speed: number, steer: number, timeSeconds: number, slide = 0, impulse = 0) {
    const turn = THREE.MathUtils.clamp(steer, -1, 1);
    const pace = THREE.MathUtils.clamp(speed / 25, 0, 1);
    const turbo = speed > 25;
    const bounce = timeSeconds ? (Math.sin(distance * 1.13) + .42 * Math.sin(distance * 2.6)) * pace * .012 : 0;
    const lean = THREE.MathUtils.clamp(turn + slide * .45, -1, 1);
    // 4개 바퀴는 노면에 두고 가속과 감속의 하중 이동을 차체에만 적용한다.
    chassis.position.y = bounce - .024 * Math.abs(impulse);
    chassis.rotation.set(.062 * impulse, 0, lean * pace * (timeSeconds ? .074 : .03));
    driver.position.set(.1 * lean, 1.565 + .6 * bounce - (turbo ? .055 : 0), -.055 + .064 * impulse);
    driver.rotation.set(.055 + pace * .06 + (turbo ? .105 : 0) - .095 * impulse,
      PI - turn * .23 + slide * .38, lean * .185, "YXZ");
    led.color.setScalar(1 + Math.max(0, -impulse) * .85);
    // 25m/s를 넘는 서버 터보 구간에만 배기구 축을 따라 분사한다.
    flame.visible = turbo;
    if (flame.visible) {
      flame.scale.z = 1.52 + .5 * Math.max(0, impulse) + .14 * Math.sin(timeSeconds * 29) + .08 * Math.sin(timeSeconds * 43);
      jet.opacity = .87 + .09 * Math.sin(timeSeconds * 27);
    } else flame.scale.z = 0;
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      const front = i < 2;
      const scale = front ? 0.88 : 1;
      wheel.position.set(side * (front ? 0.808 : 0.85), radius * scale, front ? -0.836 : 0.85);
      wheel.scale.setScalar(scale);
      const countersteer = turn * .37 - slide * .62;
      wheel.rotation.set(-side * distance / (radius * scale), (side < 0 ? PI : 0) - (front ? countersteer : 0), 0, "YXZ");
      wheel.updateMatrix();
      wheels.setMatrixAt(i, wheel.matrix);
    }
    wheels.instanceMatrix.needsUpdate = true;
  }

  let disposed = false;
  function dispose() {
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    wheels.dispose();
    rider.dispose();
    for (const material of [enamel, matte, led, jet]) material.dispose();
    releaseKit(main, kit);
    if (alternate) releaseKit(!main, alternate);
  }
  update(0, 0, 0, 0);
  return { root, update, setMain, dispose };
}

function makePlaneKit(main:boolean){
  const body=new Parts(),prop=new Parts();
  const paint=main?"#ff4322":"#176ddd",trim=main?"#ffc429":"#40e9ec";
  body.add(new THREE.SphereGeometry(1,28,18).scale(.52,.49,1.68),paint,0,0,0);
  body.add(new THREE.TorusGeometry(.43,.065,8,30).scale(1,1.34,1),ink,0,.4,-.25,PI/2);
  for(const side of sides){
    body.box(paint,side*1.25,.05,.05,2.34,.16,1.15,.08,0,-side*.17,side*.08);
    body.box(pearl,side*1.97,.12,.17,.39,.17,1.16,.08,0,-side*.17,side*.08);
    body.box(ink,side*1.63,.1,.11,.095,.17,1.16,.032,0,-side*.17,side*.08);
    body.box(trim,side*1.78,.11,.14,.09,.17,1.16,.032,0,-side*.17,side*.08);
    body.add(new THREE.SphereGeometry(.082,10,8),side<0?"#ff3050":"#35ffd1",side*2.42,.3,.74);
    body.add(new THREE.TorusGeometry(.18,.034,8,20),trim,side*1.02,.12,.55);
    body.box(trim,side*.88,.096,1.41,.12,.136,.52,.03,0,-side*.24);
    body.box(trim,side*2.38,.205,.25,.14,.35,1.1,.066,0,0,-side*.29);
    body.box(paint,side*.59,.09,1.33,1.05,.12,.53,.056,0,-side*.24);
    body.add(new THREE.CylinderGeometry(.205,.205,1.31,16),pearl,side*1.02,.12,-.16,PI/2);
    body.add(new THREE.CylinderGeometry(.175,.18,.13,16),ink,side*1.02,.12,.5,PI/2);
    prop.box(carbon,0,side*.45,0,.13,.91,.06,.025);
    prop.box(trim,0,side*.83,0,.135,.15,.067,.02);
  }
  body.box(trim,0,.38,1.36,.14,.77,.59,.069,-.39);
  body.box(pearl,0,.45,1.41,.15,.13,.61,.05,-.39);
  return {
    users:0, body:body.merge(), prop:prop.merge(),
    exhaust:new THREE.ConeGeometry(.14,1,14), trail:new THREE.ConeGeometry(.041,1,8),
  };
}

const planeKits=new Map<boolean,ReturnType<typeof makePlaneKit>>();
export function createPlane(look: Look | undefined,main:boolean){
  const kit=planeKits.get(main)??makePlaneKit(main);
  planeKits.set(main,kit);
  kit.users++;
  const root=new THREE.Group();
  const material=new THREE.MeshPhongMaterial({vertexColors:true,shininess:52});
  const rider=createDriver(look,material);
  const pilot=rider.mesh;
  pilot.scale.setScalar(.55);pilot.position.set(0,.98,-.29);pilot.rotation.y=PI;
  const fuselage=new THREE.Mesh(kit.body,material);
  const rotor=new THREE.Mesh(kit.prop,material);rotor.position.z=-1.74;
  const jet=new THREE.MeshBasicMaterial({color:0x64faff});
  const exhaust=new THREE.Mesh(kit.exhaust,jet);
  exhaust.rotation.x=PI/2;exhaust.position.set(1.02,.12,1.04);
  const left=exhaust.clone();left.position.x=-1.02;
  const vapor=new THREE.MeshBasicMaterial({color:0xe2ffff,transparent:true,depthWrite:false});
  const trail=new THREE.Mesh(kit.trail,vapor);
  trail.rotation.x=PI/2;
  const port=trail.clone();
  root.add(port,trail);
  root.add(fuselage,rotor,pilot,exhaust,left);
  let disposed=false;
  return {root,update(distance:number,speed:number,steer:number,time:number){
    const length=(speed>25?3.5:.65)+Math.abs(steer)*1.7;
    vapor.opacity=Math.min(.66,length*.14);
    port.scale.y=trail.scale.y=length;
    port.position.set(-2.37,.24,.72+length/2);
    trail.position.set(2.37,.24,.72+length/2);
    rotor.rotation.z=distance*1.7;
    pilot.rotation.z=.13*steer;
    left.visible=exhaust.visible=speed>25;
    left.scale.y=exhaust.scale.y=1+.13*Math.sin(time*52);
  },dispose(){
    if(disposed)return;
    disposed=true;
    root.removeFromParent();
    rider.dispose();
    vapor.dispose();material.dispose();jet.dispose();
    if(--kit.users===0){
      planeKits.delete(main);
      for(const geometry of [kit.body,kit.prop,kit.exhaust,kit.trail])geometry.dispose();
    }
  }};
}
