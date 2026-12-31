import * as T from "three";
import type { FieldKind } from "@/game/fieldArena";

const themes = {
  // 하늘, 수평선, 언덕, 외곽 지면, 지붕, 장식, 울타리
  paint:     [0x7365fa, 0xffdef3, 0x9860d4, 0x7046be, 0xff397c, 0x16edee, 0x422e88],
  territory: [0x3777e0, 0xffefd4, 0x6486bf, 0x7bc679, 0x4764df, 0xff545a, 0x344374],
  garden:    [0x25b7fb, 0xfffbd9, 0x5eb89b, 0x98da4a, 0xff673e, 0xffdf4a, 0xac633c],
  fruit:     [0xff8960, 0xffedbd, 0xc98886, 0xeeb363, 0xed4055, 0xffb42e, 0x99452e],
  pipes:     [0x148bea, 0xbffaff, 0x4286b5, 0x24b5ce, 0x117aaf, 0xff8336, 0x175379],
} satisfies Record<FieldKind, number[]>;

const white = 0xfff5dc, gold = 0xffcc36, ink = 0x302857, mint = 0x2ace96;
const candy = [0xff4666, gold, 0x1adfff, 0xff77b7, 0x9562fb, mint];
const pi = Math.PI;

export function buildFieldScenery(scene: T.Scene, size: number, kind: FieldKind) {
  const [sky, haze, hill, land, roof, accent, trim] = themes[kind];
  const pop = kind === "paint", half = size / 2;
  const previous = { background: scene.background, fog: scene.fog };
  const background = new T.Color(haze);
  const fog = new T.Fog(haze, size * 1.45 + 4, size + 82);
  scene.background = background;
  scene.fog = fog;
  const root = new T.Group();
  root.name = "FieldScenery-" + kind;
  root.position.set(half, 0, half);
  scene.add(root);

  const sun = new T.DirectionalLight(kind === "fruit" ? 0xffdfa6 : 0xffefcf, 2.05);
  sun.position.set(-9, 15, 7);
  root.add(sun, sun.target, new T.HemisphereLight(0xfffaff, 0xc0c1ff, 1.95));

  // 하늘의 수평선과 안개를 같은 색으로 연결한다. 상공에서도 안쪽 면만 보인다.
  const dome = new T.SphereGeometry(125, 32, 24);
  const vertices = dome.getAttribute("position");
  const gradient = new T.BufferAttribute(new Float32Array(vertices.count * 3), 3);
  const zenith = new T.Color(sky), tint = new T.Color();
  for (let i = 0; i < vertices.count; i++) {
    const t = T.MathUtils.clamp(vertices.getY(i) / 92, 0, 1);
    tint.copy(background).lerp(zenith, 1 - (1 - t) ** 3);
    gradient.setXYZ(i, tint.r, tint.g, tint.b);
  }
  dome.setAttribute("color", gradient);
  const skyMaterial = new T.MeshBasicMaterial({
    side: T.BackSide, vertexColors: true, fog: false, depthWrite: false,
  });
  const skyMesh = new T.Mesh(dome, skyMaterial);
  skyMesh.renderOrder = 10;
  root.add(skyMesh);

  // 단위 부품을 공유하고 색과 변환만 인스턴스 버퍼에 기록한다.
  const parts = {
    box: new T.BoxGeometry(),
    ball: new T.SphereGeometry(.5, 8, 5),
    tube: new T.CylinderGeometry(.5, .5, 1, 12),
    cone: new T.ConeGeometry(.5, 1, 10),
    ring: new T.TorusGeometry(.45, .05, 6, 20),
    arch: new T.TorusGeometry(.45, .05, 6, 24, pi),
    facet: new T.DodecahedronGeometry(.5),
    cloud: new T.SphereGeometry(.5, 8, 5),
    balloon: new T.SphereGeometry(.5, 14, 10),
    basket: new T.BoxGeometry(),
  };
  type Part = keyof typeof parts;
  const batches = new Map<Part, { matrix: T.Matrix4; color: number }[]>();
  const side = new T.Matrix4(), local = new T.Object3D();
  // 각 면 중앙을 원점으로 놓고 d는 경계에서 바깥쪽으로 잰 거리다.
  function put(part: Part, color: number, x: number, y: number, d: number,
               w: number, h: number, depth: number, roll = 0, yaw = 0) {
    local.position.set(x, y, -half - d);
    local.scale.set(w, h, depth);
    local.rotation.set(0, yaw, roll);
    local.updateMatrix();
    const group = batches.get(part) ?? [];
    group.push({ matrix: new T.Matrix4().multiplyMatrices(side, local.matrix), color });
    batches.set(part, group);
  }
  function tube(c: number, x: number, y: number, d: number, w: number, h: number) {
    put("tube", c, x, y, d, w, h, w);
  }
  function ball(c: number, x: number, y: number, d: number, w: number, h = w) {
    put("ball", c, x, y, d, w, h, w);
  }
  function flower(x: number, y: number, d: number, c: number, r: number) {
    tube(0x368a53, x, y / 2, d, r * .23, y);
    for (let n = 0; n < 6; n++) {
      const a = n * pi / 3;
      put(r < .25 ? "facet" : "ball", c, x - Math.sin(a) * r, y + Math.cos(a) * r, d, r, r * 1.55, r * .67, a);
    }
    ball(gold, x, y, d - r * .3, r * 1.25);
  }
  function apple(x: number, y: number, d: number, c: number, r: number) {
    for (const s of [-1, 1]) ball(c, x + s * r * .23, y, d, 1.42*r, 1.65*r);
    put("box", 0x7e3c26, x, y + r*.86, d, r*.16, r*.68, r*.16, -.25);
    put("ball", 0x73d926, x + r*.46, y + r, d, r, r*.46, r*.5, .42);
    put("ball", 0xffefbb, x - r*.41, y + r*.34, d - r*.61, r*.22, r*.38, r*.14, -.45);
  }
  function tree(x: number, d: number, h: number, n: number) {
    tube(0x8f5034, x, h*.32, d, h*.13, h*.7);
    if (kind === "territory" || kind === "pipes") {
      for (let i=0; i<2; i++) {
        const w = h * (.75 - .18*i);
        put("cone", i ? 0x3dbe97 : 0x158674, x, h*(.51+i*.27), d, w, h*.74, w);
      }
    } else {
      ball(pop ? candy[n%6] : 0x469936, x, h*.68, d, .86*h, .8*h);
      ball(pop ? candy[(n+1)%6] : 0x88d944, x-.16*h, h*.86, d, .64*h);
      if (kind === "fruit") for (const s of [-1,1]) ball(s>0 ? roof : gold, x+s*h*.19, .72*h, d-.37*h, .21*h);
    }
  }

  function village(x: number, d: number, h: number, n: number) {
    const c = n%2 ? roof : accent;
    put("box", n%3 ? white : 0xffbb92, x, h/2-.1, d, 4.6, h+.2, 4);
    put("box", trim, x, h-.2, d, 5, .4, 4.4);
    put("cone", c, x, h+1.25, d, 7.1, 2.6, 7.1, 0, pi/10);
    put("box", c, x+1.35, h+1.5, d, .62, 2.5, .65);
    put("box", white, x+1.35, h+2.8, d, .85, .35, .85);
    for (const dx of [-1.2,0,1.2]) {
      put("box", trim, x+dx, h-1.42, d-2, .79, 1.22, .15);
      put("box", n%2 ? 0x7ee6ff : gold, x+dx, h-1.36, d-2.09, .54, .85, .07);
      put("box", c, x+dx, h-2.04, d-2.12, 1, .17, .38);
    }
  }

  function bleachers(x: number, d: number, y: number) {
    for (let row=0; row<3; row++) {
      const top = y + .58 + row*.56, z = d+row*.78;
      put("box", row%2 ? trim : roof, x, top/2-.15, z, 6.3, top+.3, .85);
      put("box", white, x, top-.1, z-.44, 6.3, .14, .08);
      for (let j=0; j<8; j++) {
        const px = x+(j-3.5)*.76, py = top+.39+.08*Math.sin(j*3+row);
        const cap = candy[(j+row*2)%6];
        ball(cap, px, py-.24, z, .57, .52);
        ball(j%3 ? white : 0xffb781, px, py+.09, z, .5);
        ball(cap, px, py+.25, z, .56, .28);
        for (const s of [-1,1]) put("box", ink, px+s*.09, py+.08, z-.244, .052, .088, .025);
      }
    }
  }

  function paintGate() {
    // 벽 위에 세 가지 색의 아치와 대형 색연필을 세운다.
    [roof, gold, accent].forEach((c,i)=>{
      const span = 10-i*1.75;
      put("arch", c, 0, 3.25, 6, span, span*.91, 10);
    });
    for (const s of [-1,1]) {
      const angle = -s*.27, c = s<0 ? gold : roof;
      const pencil = (part: Part, color: number, height: number, width: number, length: number) =>
        put(part, color, s*4.9-Math.sin(angle)*height, 3.3+Math.cos(angle)*height, 5, width, length, width, angle);
      pencil("tube", c, 1, 1.15, 5);
      pencil("tube", white, 2.85, 1.19, .45);
      pencil("cone", 0xffda98, 4.32, 1.15, 1.7);
      pencil("cone", ink, 4.97, .43, .65);
      for (let i=0; i<5; i++) {
        const a = i*2*pi/5;
        put("cone", gold, 2.6*s-.42*Math.sin(a), 6+.42*Math.cos(a), 4.8, .59, .93, .44, a);
      }
      ball(gold, s*2.6, 6, 4.8, .9);
    }
  }

  function landmark() {
    if (pop) return paintGate();
    if (kind === "territory") {
      put("box", 0xffcd91, 0, 1.5, 8, 8, 3.5, 2);
      put("box", trim, 0, .87, 6.92, 2.7, 2, .22);
      put("arch", white, 0, 1.8, 6.8, 3.1, 2.7, 4);
      for (let j=-2; j<=2; j++) put("box", white, j*1.15, 3.5, 8, .78, .72, 2);
      for (const s of [-1,1]) {
        const x = s*3.9, c = s<0 ? roof : accent;
        tube(white, x, 2.1, 8, 2.6, 4.7);
        tube(trim, x, 4.3, 8, 2.95, .45);
        put("cone", c, x, 5.87, 8, 3.65, 2.9, 3.65);
        put("box", trim, x, 3, 6.7, .38, 1.15, .15);
        tube(gold, x, 7.8, 8, .1, 1.6);
        put("box", c, x+.75, 8.1, 8, 1.5, .78, .12, -.12);
        ball(gold, x, 8.65, 8, .3);
      }
    } else if (kind === "garden") {
      tube(white, 0, 2.7, 8, 3.6, 6);
      put("cone", roof, 0, 6.8, 8, 4.65, 2.8, 4.65);
      for (let i=0;i<4;i++) {
        const a = .51 + i*pi/2;
        for (const [r,w,h,c] of [[1.8,.21,3.65,trim],[2.47,.8,2.15,white],[3.39,.82,.35,roof]]) {
          put("box", c, -r*Math.sin(a), 4.6+r*Math.cos(a), 6.1-r*.08, w, h, .25, a);
        }
      }
      ball(gold, 0, 4.6, 5.65, .94);
      for (const s of [-1,1]) flower(4.6*s, 2.55, 6.7, s<0 ? 0xff78be : white, .9);
    } else if (kind === "fruit") {
      put("box", trim, 0, .64, 6, 8, 1.62, 2.4);
      for (const s of [-1,1]) tube(trim, s*3.6, 2.5, 6, .24, 4);
      for (let j=-4;j<=4;j++) {
        const c = j%2 ? white : roof;
        put("box", c, j*.94, 4, 6, .94, .52, 3.4);
        ball(c, j*.94, 3.83, 4.32, .94, 1);
        ball([accent,roof,0x99df25][(j+4)%3], j*.83, 1.74, 5.45, .82);
      }
      apple(0, 5.6, 6.5, roof, 1.9);
    } else {
      tube(white, 0, 3.3, 10, 3.6, 7.3);
      for (const y of [2,5]) tube(accent, 0, y, 10, 3.66, 1.38);
      tube(trim, 0, 6.9, 10, 4.45, .4);
      tube(gold, 0, 8, 10, 2.66, 1.85);
      put("cone", roof, 0, 9.66, 10, 4, 1.68, 4);
      for (const s of [-1,1]) {
        const x = s*4.2;
        put("arch", roof, x, 2.45, 6, 4, 4, 9);
        for (const dx of [-1.8,1.8]) {
          tube(roof, x+dx, 1.1, 6, .94, 2.77);
          tube(gold, x+dx, 2.2, 6, 1.22, .35);
        }
        put("ring", accent, x, 3.7, 5.35, 2.2, 2.2, 2.2);
        for (let i=0;i<3;i++) put("box", accent, x, 3.7, 5.35, 2, .13, .15, i*pi/3);
        ball(gold, x, 3.7, 5.2, .54);
      }
    }
  }

  function boundary() {
    const sections = Math.ceil(size / (pop ? .9 : 1.45));
    if (pop) {
      put("box", trim, 0, 3.21, .42, size+.84, .43, .63);
      put("box", white, 0, 3.49, .42, size+.84, .13, .66);
      for (let n=0; n<sections; n++) {
        const x = (n+.5)*size/sections-half;
        const c = candy[n%6];
        put("box", c, x, 3.23, .1, size/sections*.91, .28, .11);
        ball(n%2 ? gold : white, x, 3.63, .4, .27);
        if (n%3===1) {
          const h = 1.12+.53*Math.cos(n);
          tube(c, x, 3.47+h*.5, 1.38, .49, h);
          ball(c, x, 3.47+h, 1.38, .49);
        }
      }
      return;
    }
    put("box", trim, 0, .084, .15, size+.3, .22, .21);
    put("box", white, 0, .28, .15, size+.3, .11, .16);
    for (let n=0; n<=sections; n++) {
      const x = n*size/sections-half;
      put("box", trim, x, .16, .15, .19, .34, .2);
      put("box", n%2 ? roof : accent, x, .35, .15, .23, .075, .23);
      if (kind === "garden") flower(x, .36+.09*Math.cos(n), 1.35, n%2 ? white : 0xff668d, .15);
      if (kind === "pipes" && n%2===1) put("ring", white, x, .23, .66, .49, .49, .76);
    }
  }

  for (let i=0;i<4;i++) {
    side.makeRotationY(i*pi/2);
    boundary();
    // 경계 바깥만 덮는 지형. 변마다 높이를 살짝 달리해 모서리 겹침을 피한다.
    put("box", land, 0, -1.1-i*.015, 34, size+138, 2, 68);
    for (let n=-3;n<=3;n++) {
      const x = 15*n + 2*Math.cos(i+n);
      const h = 17+6*Math.sin(i*4+n*13.2);
      put("facet", hill, x, 0, 45, 32, h*2, 29, 0, n);
      if (kind === "territory" || kind === "pipes") put("facet", white, x, h*.7, 45, 12, h*.7, 11, 0, n);
      put("facet", pop ? 0xc27fec : kind==="fruit" ? 0xe3966a : 0x57b88e,
        x+7, -.8, 29, 25, h, 21, 0, i+n);
    }
    const houses = Math.floor((half+12)/6.35);
    for (let n=-houses;n<=houses;n++) {
      village(n*6.35, 17+Math.sin(n*4+i)*2, 5+2*Math.cos(n*5+i)+(pop?4:0), n+3+i);
    }
    const stand = i%2===1;
    if (stand) {
      bleachers(-3.2, 4.8, pop ? 3.2 : 0);
      bleachers(3.2, 4.8, pop ? 3.2 : 0);
      // 관중석 뒤에 테마별 간판이 보이도록 깊이를 분리한다.
      if (pop) {
        put("arch", accent, 0, 5.3, 9, 11, 10, 10);
        put("arch", roof, 0, 5.3, 9, 9, 8, 10);
      } else if (kind === "fruit") apple(0, 4.15, 9, accent, 1.69);
      else if (kind === "garden") flower(0, 4.45, 9, white, 1.3);
      else if (kind === "pipes") put("ring", accent, 0, 4, 9, 5, 5, 7);
      else put("arch", gold, 0, 2, 9, 10, 10, 7);
    } else landmark();

    for (const s of [-1,1]) {
      for (let n=0;n<4;n++) {
        tree(s*(7+n*2.65), 8.4+Math.cos(i+n)*2, (pop?7:3.4)+2*Math.sin(n+i)**2, i+n);
      }
      for (let n=0; n<Math.ceil(half/2); n++) {
        const x = (1+n*2)*s;
        if (!pop) ball(kind==="pipes" ? 0x67d6ed : 0x6dbb3b, x, -.12, 2.95, 2.36, 1.48+.4*Math.cos(n));
      }
      const x = s*(half+2), h = (pop?8:5)+i%2;
      tube(trim, x, h/2, 4, .13, h);
      ball(gold, x, h, 4, .31);
      put("box", s>0 ? accent : roof, x+s*.86, h-.71, 4, 1.72, 1, .1, -.12*s);
      put("box", white, x+s*.86, h-.71, 3.93, .52, .52, .07, pi*.25);
    }
    // 구름과 열기구는 별도 묶음으로 움직인다.
    for (let n=-2;n<=2;n++) {
      const x = n*21 + 6*Math.sin(n+i), y = 18+8*Math.cos(n*4+i);
      for (let k=-1;k<=1;k++) {
        put("cloud", 0xfffaff, x+k*4.2, y, 39, 9, k ? 4.3 : 7.8, 6.8);
      }
    }
    for (const s of [-1,1]) {
      const x = s*(10+i*2.2), y = (pop?16:11)+(i+s+1)%3*3, d = 21+5*s;
      const c = candy[(2*i+s+1)%6];
      put("balloon", c, x, y, d, 4.4, 5.1, 4.4);
      put("balloon", white, x, y+.2, d, 4.46, 1.39, 4.46);
      put("balloon", gold, x, y-2.36, d, 1.75, .77, 1.75);
      put("basket", 0xb55830, x, y-3.51, d, 1.42, .97, 1.42);
      for (const dx of [-.53,.53]) put("basket", trim, x+dx, y-2.88, d, .09, 1.13, .09);
    }
  }

  const air = new T.Group(), clouds = new T.Group();
  root.add(air, clouds);
  const material = new T.MeshLambertMaterial();
  const bright = new T.MeshBasicMaterial();
  const meshes: T.InstancedMesh[] = [];
  for (const [key, instances] of batches) {
    const mesh = new T.InstancedMesh(parts[key], key==="cloud" ? bright : material, instances.length);
    mesh.name = "field-" + key;
    instances.forEach(({ matrix, color }, index) => {
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, tint.setHex(color));
    });
    const parent = key==="cloud" ? clouds : key==="balloon" || key==="basket" ? air : root;
    parent.add(mesh);
    meshes.push(mesh);
  }
  batches.clear();
  return {
    update(time: number) {
      air.position.y = .57*Math.sin(time*.00112);
      air.rotation.y = .046*Math.sin(time*.00043);
      clouds.rotation.y = time*.000016;
    },
    dispose() {
      root.removeFromParent();
      if (scene.background === background) scene.background = previous.background;
      if (scene.fog === fog) scene.fog = previous.fog;
      for (const mesh of meshes) mesh.dispose();
      for (const geometry of Object.values(parts)) geometry.dispose();
      dome.dispose();
      skyMaterial.dispose();
      material.dispose();
      bright.dispose();
      sun.dispose();
    },
  };
}
