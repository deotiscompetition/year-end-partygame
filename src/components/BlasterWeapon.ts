import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// 총구는 -Z, 플레이어는 +Z. 모델 치수는 mm로 적고 병합할 때 월드 단위로 바꾼다.
export function weapon() {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, .01, 4);
  const gun = new T.Group();
  const white = 0xf2f6ff, teal = 0x03b8bb, navy = 0x253956, rubber = 0x101d34;
  const orange = 0xff7122, cyan = 0x21faff, ice = 0xe2ffff;
  const shell: T.BufferGeometry[] = [], light: T.BufferGeometry[] = [];
  const glass: T.BufferGeometry[] = [], aura: T.BufferGeometry[] = [];
  const side = Math.PI / 2;

  function add(shape: T.BufferGeometry, color: number, x: number, y: number, z: number,
    group = shell, yaw = 0, tilt = 0) {
    const geo = shape.index ? shape.toNonIndexed() : shape;
    if (geo !== shape) shape.dispose();
    geo.deleteAttribute("uv");
    geo.rotateZ(tilt).rotateY(yaw).translate(x,y,z);
    const rgb = new T.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors,i);
    geo.setAttribute("color",new T.BufferAttribute(colors,3));
    group.push(geo);
  }
  function box(color: number,x: number,y: number,z: number,w: number,h: number,d: number,
    radius: number, group = shell, tilt = 0) {
    add(new RoundedBoxGeometry(w,h,d,radius > 10 ? 3 : 1,radius),color,x,y,z,group,0,tilt);
  }
  function disc(color: number,x: number,y: number,z: number,r: number,d: number,group = shell,yaw = 0) {
    add(new T.CylinderGeometry(r,r,d,32).rotateX(side),color,x,y,z,group,yaw);
  }
  function loop(color: number,x: number,y: number,z: number,r: number,tube: number,group = shell,yaw = 0) {
    add(new T.TorusGeometry(r,tube,8,36),color,x,y,z,group,yaw);
  }
  function assemble(parts: T.BufferGeometry[], material: T.Material) {
    const geometry = mergeGeometries(parts,false)!.scale(.001,.001,.001);
    parts.forEach(part=>part.dispose());
    const mesh = new T.Mesh(geometry,material);
    gun.add(mesh);
    return mesh;
  }

  // 청록색 프레임과 유광 흰색 외장
  box(rubber,0,-27,-56,197,161,497,54);
  box(teal,0,-74,-94,183,97,394,42);
  box(white,0,38,-73,210,124,528,47);
  box(navy,0,2,-66,217,83,485,34);
  box(teal,0,88,-146,115,33,298,15);
  box(navy,0,97,41,120,30,151,13);
  box(orange,0,100,84,68,22,44,9);
  box(white,0,-58,-227,199,66,149,27);
  box(navy,0,-150,88,129,218,143,36);
  box(teal,0,-130,101,142,58,159,22);

  // 총열의 발광 코일과 주황색 완충 링
  disc(navy,0,0,-353,93,136);
  for (let i=0;i<3;i++) {
    const z = -322-i*24;
    loop(cyan,0,0,z,91,8,light);
    loop(teal,0,0,z-11,92,6);
  }
  disc(orange,0,0,-408,103,58);
  loop(orange,0,0,-382,91,13);
  loop(navy,0,0,-435,86,16);
  disc(cyan,0,0,-453,72,29,light);
  box(teal,0,102,-395,50,30,55,12);
  box(ice,0,118,-389,19,6,32,3,light);

  // 양측 회전식 코어와 냉각 슬롯
  for (const s of [-1,1]) {
    disc(rubber,s*107,7,-55,83,28,shell,side);
    loop(teal,s*124,7,-55,68,10,shell,side);
    disc(navy,s*125,7,-55,61,16,shell,side);
    loop(cyan,s*135,7,-55,45,10,light,side);
    loop(ice,s*143,7,-55,45,3,light,side);
    disc(teal,s*133,7,-55,33,12,shell,side);
    disc(ice,s*140,7,-55,17,6,light,side);
    disc(cyan,s*148,7,-55,64,3,aura,side);
    box(teal,s*100,58,44,17,26,151,8);
    for (let i=0;i<4;i++) {
      box(cyan,s*109,7,-168-i*32,8,27,20,4,light);
      box(rubber,s*104,9,58+i*20,17,34,10,4);
    }
    box(orange,s*84,72,-226,26,40,82,12);
    box(cyan,s*77,90,-110,12,8,103,4,light);
    box(orange,s*100,-44,101,14,37,75,7);
  }

  // 투명 렌즈와 광학 조준점
  const y = 153, z = -27;
  box(rubber,0,107,z,102,39,83,12);
  loop(navy,0,y,z,54,15);
  loop(white,0,y,z-14,54,12);
  loop(teal,0,y,z+11,53,9);
  loop(cyan,0,y,z+17,48,3,light);
  disc(0x22e9ef,0,y,z,42,2,glass);
  disc(0xff723b,0,y,z+5,6,3,light);
  for (const s of [-1,1]) {
    box(white,s*57,y,z,24,46,51,11);
    box(ice,s*29,y,z+5,19,3,3,1,light);
  }
  box(ice,0,y-26,z+5,3,18,3,1,light);

  // 후면 배터리 표시창
  box(teal,0,3,166,199,174,82,38);
  box(navy,0,5,193,173,143,61,26);
  box(rubber,0,20,220,146,85,20,10);
  box(0x15536b,0,20,230,123,56,4,2,light);
  box(0x071832,0,20,233,117,50,3,1,light);
  for (let i=0;i<5;i++) {
    box(i===0 ? 0xffaf37 : cyan,-44+i*22,20,236,15,33,3,1,light,-.13);
  }
  for (const s of [-1,1]) {
    box(orange,s*72,3,212,19,88,21,9);
    box(white,s*56,72,178,46,28,66,12);
  }
  box(cyan,0,-41,223,78,6,5,2,light);

  assemble(shell,new T.MeshPhongMaterial({vertexColors:true,shininess:64,specular:0x738da6}));
  assemble(light,new T.MeshBasicMaterial({vertexColors:true}));
  assemble(glass,new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.28,depthWrite:false}));
  assemble(aura,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,opacity:.2,blending:T.AdditiveBlending,depthWrite:false,
  }));
  const flare: T.BufferGeometry[] = [];
  add(new T.OctahedronGeometry(106).scale(1,1,2),ice,0,0,-60,flare);
  for (let i=0;i<6;i++) {
    add(new T.OctahedronGeometry(1).scale(168,29,46),cyan,0,0,-10,flare,0,i*Math.PI/6);
  }
  const flash = assemble(flare,new T.MeshBasicMaterial({
    vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
  }));
  flash.position.z = -.48;
  flash.visible = false;
  const key = new T.DirectionalLight(0xfff4e5,2.1);
  key.position.set(-3,5,3);
  const rim = new T.DirectionalLight(0x53ebff,3.1);
  rim.position.set(-3,2,-5);
  scene.add(gun,key,rim,new T.HemisphereLight(0xf2f7ff,0x9483de,1.5));
  return { scene,camera,gun,flash };
}
