import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { FieldKind } from "@/game/fieldArena";

const navy = 0x172550, rubber = 0x0f1936, ivory = 0xfff8df, gold = 0xffbc24;
const aqua = 0x00cdd4, mint = 0xaaffef, coral = 0xff4b41, steel = 0x95bbe2, lime = 0x96de29;
const half = Math.PI / 2;
const sides = [-1, 1];

// 손잡이가 원점이고 -Z가 도구의 전방이다. 부품 단위는 mm로 두고 합친 뒤 월드 단위로 바꾼다.
class Parts {
  private readonly pieces: T.BufferGeometry[] = [];
  add(source: T.BufferGeometry, color: number, x: number, y: number, z: number, rx=0, ry=0, rz=0) {
    const geo = source.index ? source.toNonIndexed() : source;
    if (geo !== source) source.dispose();
    geo.deleteAttribute("uv");
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const rgb = new T.Color(color);
    const data = new Float32Array(geo.attributes.position.count * 3);
    for (let i=0;i<data.length;i+=3) rgb.toArray(data,i);
    geo.setAttribute("color", new T.BufferAttribute(data,3));
    this.pieces.push(geo);
  }
  box(color:number,x:number,y:number,z:number,w:number,h:number,d:number,r=4,tilt=0) {
    this.add(new RoundedBoxGeometry(w,h,d,1,r),color,x,y,z,0,0,tilt);
  }
  ball(color:number,x:number,y:number,z:number,w:number,h:number,d:number,tilt=0) {
    this.add(new T.SphereGeometry(.5,18,12).scale(w,h,d),color,x,y,z,0,0,tilt);
  }
  disc(color:number,x:number,y:number,z:number,r:number,d:number,rx=half,ry=0) {
    this.add(new T.CylinderGeometry(r,r,d,24),color,x,y,z,rx,ry);
  }
  loop(color:number,x:number,y:number,z:number,r:number,t:number,rx=0,ry=0) {
    this.add(new T.TorusGeometry(r,t,8,32),color,x,y,z,rx,ry);
  }
  plate(color:number,shape:T.Shape,depth:number) {
    this.add(new T.ExtrudeGeometry(shape,{depth,bevelThickness:4,bevelSize:4,bevelSegments:2}),color,0,0,-depth/2);
  }
  build(parent:T.Group,material:T.Material) {
    const geometry = mergeGeometries(this.pieces,false)!.scale(.001,.001,.001);
    this.pieces.forEach(g=>g.dispose());
    this.pieces.length=0;
    const mesh = new T.Mesh(geometry,material);
    mesh.renderOrder=990;
    parent.add(mesh);
    return mesh;
  }
}

export function fieldTool(camera:T.PerspectiveCamera,kind:FieldKind) {
  const grip = new T.Group();
  grip.renderOrder=990;
  camera.add(grip);
  const shell = new T.MeshPhongMaterial({vertexColors:true,shininess:62,specular:0x5a6386,fog:false});
  const paint = new T.MeshPhongMaterial({shininess:72,specular:0x71677e,fog:false});
  const lights = new T.MeshBasicMaterial({vertexColors:true,fog:false});
  const materials = [shell,paint,lights];
  // 도구의 깊이를 카메라 근처의 좁은 구간에 매핑해 벽이 손을 가르지 않게 한다.
  // depthTest를 유지하므로 회전식 총열과 손가락 등 도구 내부의 앞뒤도 보존된다.
  for(const mat of materials) mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>",
      "#include <project_vertex>\ngl_Position.z = gl_Position.z * 0.008 - gl_Position.w * 0.991;");
  };
  const base = new Parts(), team = new Parts(), glow = new Parts();
  const gun = kind==="paint";
  const accent = gun ? aqua : kind==="garden" ? lime : kind==="fruit" ? coral : kind==="territory" ? gold : 0x2d9af1;
  // 손등 보호대, 커프스와 손잡이를 감싸 쥔 손가락.
  base.box(navy,0,4,0,67,208,69,21);
  base.disc(gold,0,-98,0,41,20,0);
  base.ball(rubber,44,-28,27,132,131,133,-.24);
  base.ball(ivory,50,-18,27,126,123,119,-.24);
  base.ball(steel,46,-37,71,98,79,55);
  base.box(navy,82,-87,98,134,99,123,27,.38);
  team.box(ivory,82,-80,100,141,62,126,19,.38);
  base.box(ivory,108,-128,146,132,130,136,38,.32);
  base.box(accent,112,-123,186,94,32,69,12,.32);
  for(let i=0;i<3;i++) {
    base.ball(ivory,-10,-9-i*30,25,86,33,68,.04);
    base.ball(steel,-42,-10-i*30,32,19,23,39);
  }
  base.ball(ivory,4,14,54,105,52,58,-.34);
  base.disc(navy,0,64,0,47,29,0);
  base.disc(accent,0,79,0,51,17,0);

  const movingPart = new Parts();
  let drive: (phase:number, amount:number, dt:number)=>void;
  if (gun) {
    // 회전식 6연장 도료 분사기. 총열만 회전하고 탱크와 잔량 표시기는 차체에 붙는다.
    base.disc(navy,0,145,-57,103,307);
    base.disc(ivory,0,145,-86,109,172);
    base.loop(aqua,0,145,-175,105,13);
    base.disc(rubber,0,145,-224,87,93);
    for (const s of sides) {
      base.box(aqua,96*s,134,-69,37,102,180,18);
      base.disc(navy,113*s,145,-30,46,33,half,half);
      base.disc(gold,131*s,145,-30,37,10,half,half);
      base.disc(ivory,138*s,145,-30,23,9,half,half);
      for(let i=0;i<4;i++)base.box(navy,114*s,170,-162+i*17,8,37,9,4);
      base.box(coral,88*s,214,-33,24,27,52,6);
    }
    base.disc(navy,0,233,-24,69,42,0);
    team.disc(ivory,0,272,-24,60,62,0);
    base.disc(gold,0,309,-24,64,18,0);
    base.disc(ivory,0,322,-24,54,13,0);
    glow.box(mint,0,273,36,18,45,7);
    team.loop(ivory,0,145,88,90,17);
    base.disc(aqua,0,145,99,76,38);
    base.disc(navy,0,145,123,62,18);
    base.loop(steel,0,145,132,56,4);
    for(let i=-2;i<=2;i++)glow.box(i===2?gold:mint,17*i,149,134,11,33,5,2,-.12);
    base.box(coral,0,106,131,31,10,12);
    for(let i=0;i<6;i++) {
      const angle=i*Math.PI/3,x=Math.sin(angle)*55,y=Math.cos(angle)*55;
      movingPart.disc(i%2?aqua:ivory,x,y,-368,22,229);
      movingPart.disc(navy,x,y,-457,24,60);
      movingPart.loop(gold,x,y,-485,19,5);
      movingPart.disc(rubber,x,y,-491,15,4);
      movingPart.disc(mint,x,y,-494,10,4);
    }
    for(const z of [-302,-423]) {
      movingPart.loop(navy,0,0,z,77,12);
      movingPart.loop(coral,0,0,z-5,82,7);
    }
    const barrel=movingPart.build(grip,shell);
    barrel.position.y=.145;
    const burst = new Parts();
    burst.ball(ivory,0,0,-68,91,82,138);
    for(let i=0;i<9;i++){
      const a=i*2.4;
      burst.ball(ivory,Math.cos(a)*87,Math.sin(a)*87,-i*21,21+i,32,45,a);
    }
    const splash=burst.build(grip,paint);
    splash.position.set(0,.145,-.5);
    drive=(phase,amount,dt)=>{
      barrel.rotation.z+=dt*amount*16;
      barrel.position.z=.026*phase;
      splash.visible=phase>.18;
      splash.scale.setScalar(.4+phase*.8);
      splash.rotation.z=barrel.rotation.z;
    };
  } else {
    base.disc(steel,0,153,0,28,155,0);
    for(let i=0;i<4;i++)base.disc(navy,0,103+i*14,0,34,9,0);
    team.disc(ivory,0,175,0,37,31,0);
    base.disc(gold,0,193,0,40,13,0);
    glow.box(mint,0,176,38,31,9,6);
    if(kind==="garden"){
      const blade=new T.Shape();
      blade.moveTo(-28,196);blade.quadraticCurveTo(-131,215,-70,362);
      blade.quadraticCurveTo(-44,419,0,457);blade.quadraticCurveTo(44,419,70,362);
      blade.quadraticCurveTo(131,215,28,196);blade.closePath();
      movingPart.plate(steel,blade,18);
      movingPart.ball(ivory,0,314,9,130,205,21);
      movingPart.ball(lime,0,229,18,106,100,32);
      movingPart.box(navy,0,239,40,10,83,6);
      for(const s of sides)movingPart.ball(0x288744,25*s,269+9*s,39,38,75,17,-s*.74);
      movingPart.disc(gold,0,208,36,11,18);
      const shovel=movingPart.build(grip,shell);
      drive=phase=>{shovel.rotation.y=phase*.55;};
    }else if(kind==="pipes"){
      // 조절 나사와 스패너 양쪽 턱
      base.box(navy,0,239,0,74,116,45,10);
      base.box(accent,0,234,20,57,91,23,10);
      movingPart.box(steel,0,319,0,190,93,69,29);
      for(const s of sides) {
        movingPart.box(steel,s*79,375,0,51,121,65,12,-s*.18);
        movingPart.box(ivory,s*61,385,7,17,82,58,4,-s*.18);
        movingPart.disc(navy,s*68,325,33,14,10);
        movingPart.disc(gold,s*68,325,39,8,5);
      }
      movingPart.box(navy,0,313,31,101,54,18,9);
      for(let i=-2;i<=2;i++)movingPart.box(gold,i*16,313,45,12,42,16,4,-.22);
      const jaw=movingPart.build(grip,shell);
      drive=phase=>{jaw.rotation.y=-phase*.45;};
    }else if(kind==="territory"){
      base.box(navy,0,219,0,111,86,91,22);
      base.box(gold,0,237,0,131,36,101,15);
      movingPart.disc(ivory,0,349,0,17,238,0);
      movingPart.ball(gold,0,472,0,58,58,58);
      for(let i=0;i<3;i++)movingPart.disc(navy,0,270+i*21,0,22,10,0);
      const piston=movingPart.build(grip,shell);
      const pennant=new T.Shape();
      pennant.moveTo(-12,441);pennant.lineTo(-169,454);pennant.lineTo(-126,393);
      pennant.lineTo(-181,337);pennant.lineTo(-12,322);pennant.closePath();
      const cloth=new Parts();cloth.plate(ivory,pennant,7);
      const flag=cloth.build(grip,paint);
      const emblem=new Parts();
      emblem.box(ivory,-87,390,8,51,51,6,5,Math.PI/4);
      emblem.disc(navy,-87,390,13,13,5);
      const mark=emblem.build(grip,shell);
      let wave=0;
      drive=(phase,amount,dt)=>{
        wave+=dt*(4+amount);
        const angle=Math.sin(wave)*.14;
        piston.position.y=flag.position.y=mark.position.y=phase*.097;
        mark.rotation.y=angle;
        flag.rotation.y=angle;
      };
    }else{
      base.box(coral,0,232,0,128,83,91,32);
      base.loop(navy,0,231,42,29,8);
      base.disc(ivory,0,231,45,25,9);
      movingPart.box(ivory,20,65,0,36,119,42,17,-.42);
      movingPart.box(gold,28,151,0,35,84,43,14,.58);
      movingPart.ball(lime,12,187,0,47,63,48,.58);
      const right=movingPart.build(grip,shell);
      const left=right.clone();grip.add(left);
      right.position.set(.048,.242,0);left.position.set(-.048,.242,0);
      left.rotation.y=Math.PI;
      const apple=new Parts();
      apple.ball(coral,0,0,0,114,117,114);
      apple.ball(lime,15,66,0,39,56,14,-.98);
      apple.ball(ivory,-22,18,49,18,24,10);
      const fruit=apple.build(grip,shell);
      drive=phase=>{
        right.rotation.z=phase*.29;
        left.rotation.z=-phase*.29;
        fruit.position.y=.389-.052*phase;
        fruit.scale.setScalar(.6+.35*phase);
      };
    }
  }
  base.build(grip,shell);team.build(grip,paint);glow.build(grip,lights);
  const sleeve=new T.Mesh(new T.CylinderGeometry(.081,.065,1,24),paint);
  sleeve.renderOrder=990;
  grip.add(sleeve);
  const wrist=new T.Vector3(.108,-.128,.146);
  const upper=new T.Vector3(),up=new T.Vector3(0,1,0),inverse=new T.Quaternion();
  const period={paint:.125,territory:.5,garden:.325,fruit:.3,pipes:.375}[kind];
  let last=0,stride=0,walk=0,charge=0,cycle=1,held=false;
  return {
    update(time:number,moving:boolean,active:boolean,color:string) {
      paint.color.set(color);
      const dt=T.MathUtils.clamp((time-last)/1000,0,.065);
      last=time;
      walk+=((moving?1:0)-walk)*(1-Math.exp(-dt*10));
      stride+=dt*10;
      charge+=((active?1:0)-charge)*(1-Math.exp(-dt*(active?30:10)));
      // 한 번만 눌러도 도구가 끝까지 움직이고, 누르는 동안 실제 게임 주기에 맞춰 반복한다.
      if(active&&!held)cycle=0;
      held=active;
      cycle+=dt/period;
      if(cycle>=1)cycle=active?cycle%1:1;
      const phase=cycle===1?0:Math.sin(Math.PI*cycle)**2;
      const narrow=Math.min(1,camera.aspect/.92);
      const bounce=walk*.009*Math.cos(stride*2)+Math.sin(time*.0023)*.003;
      grip.scale.setScalar((gun?.73:.88)*narrow);
      grip.position.set((gun?.249:.286)*narrow+walk*.012*Math.sin(stride),
        (gun?-.255:-.236)+bounce+(gun?.007:-.028)*phase,-.548+phase*(gun?.035:-.053));
      grip.rotation.set((gun?.03:-.58)+phase*(gun?.064:-.59),(gun?.29:.12),
        (gun?-.09:.18)+walk*.034*Math.sin(stride)-phase*(kind==="pipes"?.62:.05),"YXZ");
      // 회전하는 장갑과 고정된 팔꿈치 사이를 연결해 휘두르는 중에도 팔이 끊기지 않는다.
      upper.set(.38*narrow,-.47,-.28).sub(grip.position)
        .applyQuaternion(inverse.copy(grip.quaternion).invert()).divideScalar(grip.scale.x);
      sleeve.position.lerpVectors(wrist,upper,.5);
      sleeve.scale.y=upper.sub(wrist).length();
      sleeve.quaternion.setFromUnitVectors(up,upper.normalize());
      drive(phase,charge,dt);
    },
    dispose() {
      grip.removeFromParent();
      const geometry=new Set<T.BufferGeometry>();
      grip.traverse(node=>{ if(node instanceof T.Mesh)geometry.add(node.geometry); });
      geometry.forEach(g=>g.dispose());
      materials.forEach(m=>m.dispose());
    },
  };
}
