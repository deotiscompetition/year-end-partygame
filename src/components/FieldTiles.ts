import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { FieldFrame } from "@/game/fieldArena";
import { fieldColor } from "@/game/fieldStyle";

const tau = Math.PI * 2;
const white = new T.Color(0xffffff);
type Game = FieldFrame["field"];

// 한 번 그린 표면을 모든 칸이 공유한다. 캔버스는 면의 질감에만 사용한다.
function surface(draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  draw(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function panel(game: Game) {
  return surface(g => {
    const concrete = game === "paint";
    const garden = game === "garden";
    const metal = game === "pipes";
    const radius = concrete ? 4 : 22;
    function slab(inset: number, color: string) {
      g.fillStyle = color;
      g.beginPath();
      g.roundRect(inset, inset, 256 - inset * 2, 256 - inset * 2, radius);
      g.fill();
    }
    g.fillStyle = "#696969";
    g.fillRect(0, 0, 256, 256);
    slab(2, "#ababab");
    slab(5, "#ffffff");
    slab(9, concrete ? "#ededed" : "#fafafa");
    let seed = 736;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let i = 0; i < (concrete ? 3800 : 160); i++) {
      g.fillStyle = i % 2 ? "#00000017" : "#ffffff94";
      const r = random() * (concrete ? 1.6 : 4.2);
      g.fillRect(random() * 256, random() * 256, r * 1.7, r);
    }
    if (garden) {
      const soil = g.createRadialGradient(128, 128, 25, 128, 128, 111);
      soil.addColorStop(0, "#00000050");
      soil.addColorStop(1, "#00000000");
      g.fillStyle = soil;
      g.fillRect(0, 0, 256, 256);
    }
    for (let i = 0; i < 4; i++) {
      if (concrete || metal) {
        g.fillStyle = "#ffffff";
        g.beginPath(); g.arc(24, 26, 6, 0, tau); g.fill();
        g.fillStyle = "#858585";
        g.beginPath(); g.arc(24, 24, 6, 0, tau); g.fill();
        if (metal) {
          g.fillStyle = "#00000045";
          for (let j = 0; j < 3; j++) g.fillRect(39 + j * 8, 20, 4, 12);
        }
      } else {
        g.fillStyle = "#00000025";
        g.beginPath(); g.ellipse(37, 39, 10, 5, .58, 0, tau); g.fill();
        g.beginPath(); g.ellipse(54, 32, 4, 7, .8, 0, tau); g.fill();
      }
      g.translate(256, 0); g.rotate(tau / 4);
    }
  });
}

function spray() {
  return surface(g => {
    g.translate(128, 128);
    g.fillStyle = "#fff";
    g.shadowColor = "#00000066";
    g.shadowBlur = 3;
    g.shadowOffsetY = 2;
    g.beginPath();
    for (let i = 0; i < 96; i++) {
      const a = i * tau / 96;
      const r = 93 + 8 * Math.sin(5 * a) + 4 * Math.cos(9 * a) + 15 * Math.cos(13 * a) ** 8;
      g.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    g.closePath(); g.fill();
    g.shadowBlur = 0;
    for (let i = 0; i < 100; i++) {
      const a = i * 2.4, r = 91 + (i * 17 % 32);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      g.fillStyle = i % 3 ? "#fff" : "#efefef";
      g.beginPath(); g.arc(x, y, 1 + (i * 13 % 7), 0, tau); g.fill();
    }
    g.fillStyle = "#fff";
    for (const x of [-54, -39, 29, 65]) {
      g.beginPath(); g.roundRect(x, 52, x % 2 ? 6 : 10, 44 + Math.abs(x) % 28, 6); g.fill();
    }
    g.strokeStyle = "#00000018"; g.lineWidth = 6; g.lineCap = "round";
    g.beginPath(); g.arc(0, 0, 71, .05, 1.32); g.stroke();
  });
}

function reticle() {
  return surface(g => {
    g.translate(128,128);
    for (let i = 0; i < 4; i++) {
      g.lineJoin = g.lineCap = "round";
      g.beginPath(); g.moveTo(-110, -56); g.lineTo(-110, -110); g.lineTo(-56, -110);
      g.moveTo(-14, -108); g.lineTo(0, -93); g.lineTo(14, -108);
      g.lineWidth = 21; g.strokeStyle = "#352124"; g.stroke();
      g.lineWidth = 13; g.strokeStyle = "#ffce35"; g.stroke();
      g.lineWidth = 5; g.strokeStyle = "#ffffe7"; g.stroke();
      g.rotate(tau/4);
    }
  });
}

// 작은 부품은 모형당 한 번 합쳐 위치와 색만 인스턴스별로 전송한다.
function model() {
  const pieces: T.BufferGeometry[] = [];
  function part(geo: T.BufferGeometry, tint: number, x: number, y: number, z: number,
    rx = 0, ry = 0, rz = 0) {
    geo.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z);
    const color = new T.Color(tint);
    const rgb = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    geo.setAttribute("color", new T.BufferAttribute(rgb, 3));
    pieces.push(geo.index ? geo.toNonIndexed() : geo);
    if (geo.index) geo.dispose();
  }
  function bead(tint: number, x: number, y: number, z: number, w: number, h = w, d = w) {
    part(new T.IcosahedronGeometry(1).scale(w,h,d), tint,x,y,z);
  }
  function leaf(angle: number, y: number, length: number, tilt: number, tint: number) {
    const r = Math.sin(tilt) * length;
    part(new T.OctahedronGeometry(1).scale(.047,length,.086),tint,
      Math.cos(angle)*r,y + Math.cos(tilt)*length,-Math.sin(angle)*r,0,angle,-tilt);
  }
  function tube(tint: number, r: number, h: number, y: number, z = 0, horizontal = false, open = false) {
    part(new T.CylinderGeometry(r,r,h,8,1,open),tint,0,y,z,horizontal ? tau/4 : 0);
  }
  function build() {
    const merged = mergeGeometries(pieces);
    for (const p of pieces) p.dispose();
    return merged;
  }
  return { part, bead, leaf, tube, build };
}

function plant(flower: boolean) {
  const m = model();
  m.bead(0x925132,0,.038,0,.26,.08,.21);
  if (flower) {
    m.tube(0x367338,.026,.31,.19);
    for (let i=0;i<3;i++) m.leaf(i*tau/3,.09,.13,1.03,0x71cd47);
    for (let i=0;i<7;i++) {
      const a = i*tau/7;
      m.bead(i%2 ? 0xff83ae : 0xff5287, .127*Math.cos(a), .34+.055*Math.sin(a),
        .112*Math.sin(a), .097,.066,.097);
    }
    m.bead(0xffca27,0,.38,0,.115,.09,.115);
    m.bead(0xfff3ac,.03,.445,.02,.027);
  } else {
    for (let i=0;i<7;i++) m.leaf(i*2.4,.065,.164+(i%3)*.024,.28+.16*i,
      [0x7fda32,0x3eaa3b,0xadf03d][i%3]);
  }
  return m.build();
}

function fruit(kind: number) {
  const m = model();
  if (kind === 1 || kind === 4) {
    const curve = kind === 1
      ? [[0,.02],[.104,.076],[.19,.245],[.175,.321],[.108,.362],[0,.37]]
      : [[0,.02],[.152,.055],[.193,.15],[.163,.247],[.09,.327],[.071,.389],[0,.402]];
    m.part(new T.LatheGeometry(curve.map(([r,y])=>new T.Vector2(r,y)),10),
      kind===1 ? 0xff304f : 0xc0e435,0,0,0);
    if (kind===1) {
      for (let i=0;i<12;i++) {
        const a=i*tau/12, r=i%2 ? .18 : .14;
        m.part(new T.OctahedronGeometry(.019).scale(1,1.6,1),0xffec97,
          r*Math.cos(a),i%2 ? .274 : .149,r*Math.sin(a));
      }
      for(let i=0;i<5;i++)m.leaf(i*tau/5,.366,.091,1.76,0x3f9f41);
    }
  } else if (kind===3) {
    m.bead(0x7a3ac8,0,.094,0,.094);
    for(let i=0;i<8;i++){
      const a=i*2.4;
      m.bead(i%2 ? 0x9653ec : 0x6735be,.105*Math.cos(a),.163+i*.024,.105*Math.sin(a),.112);
    }
  } else if (kind===5) {
    for(let i=0;i<12;i++)m.part(new T.SphereGeometry(.228,2,6,i*tau/12,tau/12),
      i%2 ? 0x187847 : 0x64cd5b,0,.236,0);
    return m.build();
  } else {
    m.part(new T.SphereGeometry(.212,10,7).scale(1,.85,1),0xff930e,0,.19,0);
  }
  m.tube(0x74432b,.015,.09,.41);
  m.leaf(.35,.39,.09,1.15,0x439f39);
  if(kind!==3)m.bead(0xfff5ca,-.086,.294,.131,.032,.042,.032);
  return m.build();
}

function flag() {
  const m = model();
  m.tube(0x483f55,.071,.044,.022);
  m.tube(0xffefbc,.016,.408,.228);
  m.bead(0xffc64b,0,.451,0,.035);
  const cloth = new T.BoxGeometry(.29,.165,.016,6,1,1);
  const pos = cloth.attributes.position;
  for (let i=0;i<pos.count;i++) {
    const t = pos.getX(i)/.29+.5;
    pos.setZ(i,pos.getZ(i)+.035*Math.sin(t*tau));
    pos.setY(i,pos.getY(i)-.032*t);
  }
  cloth.computeVertexNormals();
  m.part(cloth,0xffffff,.149,.333,0);
  return m.build();
}

function jewel() {
  const m = model();
  m.tube(0x704346,.185,.049,.031);
  m.tube(0xffbe31,.16,.042,.074);
  m.part(new T.CylinderGeometry(.198,.028,.178,7),0x04b3de,0,.218,0);
  m.part(new T.CylinderGeometry(.095,.198,.112,7),0x79faff,0,.363,0);
  m.bead(0xf3ffff,-.062,.395,.094,.038);
  return m.build();
}

function pipePart(hub: boolean) {
  const m = model();
  if (hub) {
    m.tube(0x667c93,.155,.145,.114,0,false,true);
    m.tube(0xffedb7,.155,.029,.2);
    m.tube(0xffffff,.107,.025,.226);
  } else {
    m.tube(0xffffff,.091,.417,.104,-.291,true);
    m.tube(0x60768e,.119,.09,.104,-.435,true);
    m.tube(0xf3f8ff,.12,.022,.104,-.405,true,true);
  }
  return m.build();
}

function spring() {
  const m = model();
  m.tube(0x4786a5,.221,.11,.062);
  m.tube(0xffe39c,.23,.044,.131);
  m.tube(0x04cfff,.193,.021,.16);
  m.bead(0x27e3ff,0,.245,0,.074,.141,.074);
  for (let i=0;i<5;i++) {
    const a=i*tau/5;
    m.bead(0x9dffff,.128*Math.cos(a),.242+.037*(i%3),.128*Math.sin(a),.034,.055,.034);
  }
  return m.build();
}

// 빈 슬롯을 남겨 두면 GPU가 사라진 열매까지 처리한다. 마지막 원소를 빈자리로 이동한다.
function batch(root: T.Group, geometry: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geometry, material, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
    .setUsage(T.DynamicDrawUsage);
  const colors = mesh.instanceColor;
  const slots = new Map<number, number>();
  const keys: number[] = [];
  let low = capacity, high = -1;
  root.add(mesh);
  function dirty(slot: number) {
    low = Math.min(low, slot);
    high = Math.max(high, slot);
  }
  function put(key: number, transform: T.Object3D, color = white) {
    let slot = slots.get(key);
    if (slot === undefined) {
      slot = mesh.count++;
      slots.set(key, slot);
      keys[slot] = key;
    }
    transform.updateMatrix();
    mesh.setMatrixAt(slot, transform.matrix);
    mesh.setColorAt(slot, color);
    dirty(slot);
  }
  function remove(key: number) {
    const slot = slots.get(key);
    if (slot === undefined) return;
    slots.delete(key);
    const last = --mesh.count;
    if (slot === last) return;
    const moved = keys[last];
    keys[slot] = moved;
    slots.set(moved, slot);
    mesh.instanceMatrix.copyAt(slot, mesh.instanceMatrix, last);
    colors.copyAt(slot, colors, last);
    dirty(slot);
  }
  function flush() {
    mesh.visible = mesh.count > 0;
    if (high < low) return;
    for (const attr of [mesh.instanceMatrix, colors]) {
      attr.addUpdateRange(low * attr.itemSize, (high - low + 1) * attr.itemSize);
      attr.needsUpdate = true;
    }
    low = capacity;
    high = -1;
  }
  return { put, remove, flush, dispose() { mesh.dispose(); geometry.dispose(); } };
}

function place(surface: T.Object3D, size: number, index: number, lift: number) {
  const wall = index - size*size;
  const along = index % size + .5;
  if (wall < 0) {
    surface.rotation.set(-tau/4,0,0);
    surface.position.set(along,lift,Math.floor(index/size)+.5);
  } else {
    const face = Math.floor(wall / (3*size));
    const y = Math.floor(wall / size) % 3 + .5;
    surface.rotation.set(0,-face*tau/4,0);
    if (face === 0) surface.position.set(along,y,lift);
    if (face === 1) surface.position.set(size-lift,y,along);
    if (face === 2) surface.position.set(along,y,size-lift);
    if (face === 3) surface.position.set(lift,y,along);
  }
}

const ground = {
  paint: [0xb9c1c7,0xc2cace], territory: [0xe5dabe,0xf6edcf], garden: [0xd78852,0xe79a61],
  fruit: [0x83c665,0x99d977], pipes: [0x7998af,0x87a6b8],
};

export function fieldTiles(scene: T.Scene, initial: FieldFrame) {
  const { size, field } = initial;
  const floorCount = size * size;
  const total = floorCount + (field === "paint" ? size * 12 : 0);
  const root = new T.Group();
  root.name = "FieldTiles";
  scene.add(root);
  const batches: ReturnType<typeof batch>[] = [];
  const prop = new T.MeshPhongMaterial({ vertexColors: true, shininess: 24, specular: 0x353535 });
  const base = new T.MeshLambertMaterial({ map: panel(field) });
  const paint = field === "paint" ? new T.MeshPhongMaterial({
    map: spray(), alphaTest: .34, shininess: 38, specular: 0x666666,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  }) : undefined;
  function add(geometry: T.BufferGeometry, material: T.Material = prop, capacity = floorCount) {
    const group = batch(root, geometry, material, capacity);
    batches.push(group);
    return group;
  }
  const tiles = add(new T.BoxGeometry(1,1,.06), base, total);
  const splashes = paint && add(new T.PlaneGeometry(), paint, total);
  const flags = field === "territory" && add(flag());
  const props = new Map<number, ReturnType<typeof batch>>();
  if (field === "garden") {
    props.set(1,add(plant(false)));
    props.set(2,add(plant(true)));
  }
  if (field === "fruit") for(let i=1;i<=5;i++)props.set(i,add(fruit(i)));
  if (field === "territory") props.set(1,add(jewel()));
  const pipes = field === "pipes" && {
    hub: add(pipePart(true)), arm: add(pipePart(false),prop,4*floorCount),
    source: add(spring(),prop,size), flowers: add(plant(true),prop,3*size),
  };
  const shadow = new T.MeshBasicMaterial({
    map:surface(g=>{
      const shade=g.createRadialGradient(128,128,12,128,128,127);
      shade.addColorStop(0,"#26161ccd"); shade.addColorStop(.6,"#30191962"); shade.addColorStop(1,"#30191900");
      g.fillStyle=shade; g.fillRect(0,0,256,256);
    }),transparent:true,depthWrite:false,opacity:.68,
  });
  const shadows = props.size ? add(new T.PlaneGeometry(.73,.61),shadow) : undefined;
  const cursor = new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({
    map:reticle(),transparent:true,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  }));
  cursor.renderOrder=4;
  root.add(cursor);
  const dummy = new T.Object3D();
  const sides = new Map<number,T.Color>();
  const palette = ground[field].map(c=>new T.Color(c));
  const tileColor = new T.Color();
  const wet = new T.Color(0x1adcff), dry = new T.Color(0xffaa55);
  const waiting = new T.Color(0xb99381);
  const previousCells = new Int16Array(total).fill(-1);
  const previousOwners = new Int32Array(total).fill(-1);
  let board = -1;
  function draw(index: number, cell: number, owner: number) {
    const x = index % size, z = Math.floor(index / size);
    const side = owner > 0 ? sides.get(owner) ?? new T.Color(fieldColor(owner)) : white;
    if (owner>0) sides.set(owner,side);
    tileColor.copy(palette[(x+z)%2]);
    if(owner>0) tileColor.lerp(side,field==="territory" ? .86 : field==="paint" ? .13 : .32);
    dummy.scale.setScalar(1);
    place(dummy,size,index,-.03);
    tiles.put(index,dummy,tileColor);
    if(splashes) {
      if (!owner) splashes.remove(index);
      else {
        place(dummy,size,index,.002);
        dummy.rotateZ(index<floorCount ? index*2.4 : .09*Math.sin(index));
        splashes.put(index,dummy,side);
      }
      return;
    }
    const flow = (cell & 16) !== 0;
    dummy.position.set(x+.5,0,z+.5);
    dummy.rotation.set(0,0,0);
    if (pipes) {
      const tint = flow ? wet : dry;
      pipes.hub.put(index,dummy,tint);
      for (let i=0;i<4;i++) {
        const key = index*4+i;
        if (!(cell & (1<<i))) pipes.arm.remove(key);
        else {
          dummy.rotation.y = -i*tau/4;
          pipes.arm.put(key,dummy,tint);
        }
      }
      if (x===0) {
        dummy.position.x=.23;
        pipes.source.put(z,dummy);
      }
      if (x===size-1) {
        for(let i=0;i<3;i++) {
          dummy.position.set(size-.19,0,z+.22+i*.28);
          dummy.scale.setScalar(flow ? .72 : .48);
          pipes.flowers.put(z*3+i,dummy,flow ? white : waiting);
        }
      }
      return;
    }
    const kind = flags && owner ? 0 : cell;
    const previous = flags && previousOwners[index]>0 ? 0 : previousCells[index];
    if (kind!==previous) props.get(previous)?.remove(index);
    if (flags) {
      if (owner) {
        dummy.rotation.y = (index%3-1)*.45;
        flags.put(index,dummy,side);
      } else flags.remove(index);
    }
    if (kind) {
      dummy.rotation.y = index*2.4;
      props.get(kind)?.put(index,dummy);
    }
    if (kind || (flags && owner)) {
      place(dummy,size,index,.002);
      shadows?.put(index,dummy);
    } else shadows?.remove(index);
  }
  function update(frame: FieldFrame, target: number, time: number) {
    const refresh = board!==frame.board;
    for (let i=0;i<total;i++) {
      const value=frame.cells[i]??0, owner=frame.owners[i]??0;
      if (!refresh && value===previousCells[i] && owner===previousOwners[i]) continue;
      draw(i,value,owner);
      previousCells[i]=value;
      previousOwners[i]=owner;
    }
    board=frame.board;
    for (const b of batches) b.flush();
    cursor.visible=Number.isInteger(target)&&target>=0&&target<total;
    if (cursor.visible) {
      place(cursor,size,target,.008);
      cursor.scale.setScalar(.97+.055*Math.sin(time*.009));
    }
  }
  update(initial,-1,0);
  return {
    update,
    dispose() {
      scene.remove(root);
      for (const b of batches) b.dispose();
      cursor.geometry.dispose();
      for (const mat of [base,prop,paint,shadow,cursor.material]) {
        mat?.map?.dispose();
        mat?.dispose();
      }
    },
  };
}
