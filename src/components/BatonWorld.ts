import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { decodeStyle, styleColor } from "@/game/avatar";
import { animal, wardrobe, type Place } from "./TagCostume";
import { faceCanvas } from "./TagScene";
import { batonColor, type BatonPlayer } from "./BatonStage";

const PI = Math.PI;
const up = new T.Vector3(0,1,0);
const smooth = T.MathUtils.smoothstep;
const star = new T.Shape(Array.from({length:10},(_,i)=>new T.Vector2(
  Math.sin(i*PI/5),Math.cos(i*PI/5)).multiplyScalar(i%2?.24:.5)));

// 움직이는 관절별로 의상과 동물 장식을 합쳐, 네 명을 표시해도 재질을 매 프레임 만들지 않는다.
function costume(material:T.Material, build:(place:Place)=>void) {
  const parts:T.BufferGeometry[]=[];
  const tint=new T.Color();
  build((shape,color,x,y,z,w,h,d,tilt=0)=>{
    let g:T.BufferGeometry;
    switch(shape) {
      case "hood":g=new RoundedBoxGeometry(1,1,1,4,.46);break;
      case "box":g=new RoundedBoxGeometry(1,1,1,1,.12);break;
      case "round":g=new T.SphereGeometry(.5,18,12);break;
      case "ring":g=new T.TorusGeometry(.39,.11,8,24);break;
      case "star":g=new T.ExtrudeGeometry(star,{depth:1,bevelEnabled:false}).translate(0,0,-.5);break;
      case "point":g=new T.ConeGeometry(.5,1,20);break;
      case "skirt":g=new T.CylinderGeometry(.25,.5,1,18);break;
    }
    if(g.index)g=g.toNonIndexed();
    g.deleteAttribute("uv");
    g.scale(w,h,d).rotateZ(tilt).translate(x,y,z);
    tint.set(color);
    const rgb=new Float32Array(g.attributes.position.count*3);
    for(let j=0;j<rgb.length;j+=3)tint.toArray(rgb,j);
    g.setAttribute("color",new T.BufferAttribute(rgb,3));
    parts.push(g);
  });
  const combined=mergeGeometries(parts);
  for(const p of parts)p.dispose();
  return new T.Mesh(combined,material);
}

function face(avatar:string|null) {
  const pixels=new T.CanvasTexture(faceCanvas(avatar));
  pixels.colorSpace=T.SRGBColorSpace;
  pixels.magFilter=T.NearestFilter;
  const plane=new T.PlaneGeometry(1.28,1.01,18,16).translate(0,-.085,0);
  const v=plane.attributes.position;
  for(let i=0;i<v.count;i++){
    const x=Math.max(0,Math.abs(v.getX(i))/1.77-.04);
    const y=Math.max(0,Math.abs(v.getY(i))/1.49-.04);
    v.setZ(i,1.31*(.04+Math.sqrt(Math.max(0,.46**2-x*x-y*y)))+.012);
  }
  return new T.Mesh(plane,new T.MeshBasicMaterial({map:pixels,alphaTest:.45}));
}

// 앞선 손목과 봉 끝의 3D 좌표를 따라 굵기와 투명도가 줄어드는 리본을 만든다.
function ribbon(color:string) {
  const geo=new T.BufferGeometry();
  const steps=12;
  const vertices=new T.BufferAttribute(new Float32Array(steps*6),3).setUsage(T.DynamicDrawUsage);
  const colors=new Float32Array(steps*8);
  const indices:number[]=[];
  const rgb=new T.Color(color);
  for(let i=0;i<steps;i++){
    const a=(1-i/(steps-1))**1.6;
    colors.set([rgb.r,rgb.g,rgb.b,.03*a,rgb.r,rgb.g,rgb.b,.69*a],i*8);
    const j=i*2;
    if(i>0)indices.push(j-2,j-1,j,j,j-1,j+1);
  }
  geo.setAttribute("position",vertices);
  geo.setAttribute("color",new T.BufferAttribute(colors,4));
  geo.setIndex(indices);
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending});
  material.forceSinglePass=true;
  const mesh=new T.Mesh(geo,material);
  mesh.frustumCulled=false;
  const point=new T.Vector3();
  let filled=0;
  function trace(matrix:T.Matrix4,weight:number) {
    mesh.visible=weight>.002;
    if(!mesh.visible){filled=0;return;}
    vertices.array.copyWithin(6,0,steps*6-6);
    point.set(0,.36,0).applyMatrix4(matrix);
    vertices.setXYZ(0,point.x,point.y,point.z);
    point.set(0,1.51,0).applyMatrix4(matrix);
    vertices.setXYZ(1,point.x,point.y,point.z);
    filled=Math.min(steps,filled+1);
    geo.setDrawRange(0,6*(filled-1));
    vertices.needsUpdate=true;
    material.opacity=weight;
  }
  return {mesh,trace};
}

function performer(player:BatonPlayer,color:string) {
  const rig=new T.Group();
  const style=decodeStyle(player.avatarBase);
  const fabric=styleColor(style);
  const plush=new T.MeshPhongMaterial({vertexColors:true,shininess:24,specular:0x32304a});
  const glow=new T.MeshBasicMaterial({color});
  const white=new T.MeshBasicMaterial({color:0xf4fffa});
  const body=costume(plush,place=>{
    place("round",fabric,0,-.87,-.16,1.1,1.13,.98);
    if(style.clothes==="basic")place("round","#fff6d9",0,-.94,.21,.59,.62,.27);
    wardrobe({...style,item:"none",hat:"none"},fabric,0,place);
  });
  const head=costume(plush,place=>{
    animal(style.suit,0,place);
    wardrobe({...style,item:"none",clothes:"basic"},fabric,0,place);
  });
  head.add(face(player.avatar));body.add(head);
  const freeArm=costume(plush,place=>{
    place("round",fabric,.65,-.87,.15,.47,.41,.61);
    if(style.item==="none")place("round","#ffdbb9",.83,-.89,.38,.39,.39,.42);
    else wardrobe({...style,clothes:"basic",hat:"none"},fabric,0,place);
  });
  body.add(freeArm);
  const legs=[-1,1].map(s=>{
    const foot=costume(plush,place=>{
      place("round",fabric,0,.35,-.035,.48,.72,.48,s*.08);
      place("round","#fff5df",0,.17,.07,.52,.32,.72);
      place("round",color,0,.068,.065,.54,.135,.74);
    });
    rig.add(foot);
    return foot;
  });
  const arm=new T.Mesh(new T.SphereGeometry(.5,18,12),new T.MeshPhongMaterial({color:fabric}));
  const hand=new T.Group();
  const handle=costume(plush,place=>{
    place("round","#ffe2c8",0,0,0,.42,.39,.39);
    place("round","#fff1cf",.13,.06,.13,.19,.24,.19,-.6);
    place("round","#1a2242",0,0,0,.18,.84,.18);
    for(const s of [-1,1]){
      place("round","#ffb827",0,.31*s,0,.245,.138,.245);
      place("round","#13386c",0,.38*s,0,.19,.083,.19);
    }
  });
  hand.add(handle);
  const beam=new T.Mesh(new T.CapsuleGeometry(.078,1.13,6,14),white);
  beam.position.y=.97;
  const aura=new T.Mesh(new T.CapsuleGeometry(.115,1.14,6,14),
    new T.MeshBasicMaterial({color,transparent:true,opacity:.68,depthWrite:false}));
  aura.position.y=.97;
  const haze=new T.Mesh(new T.CapsuleGeometry(.184,1.14,6,14),
    new T.MeshBasicMaterial({color,transparent:true,opacity:.22,depthWrite:false,blending:T.AdditiveBlending}));
  haze.position.y=.97;
  hand.add(beam,aura,haze);
  const trail=ribbon(color);
  rig.add(body,arm,hand,trail.mesh);

  const podium=new T.Mesh(new T.CylinderGeometry(1.43,1.53,.21,48),
    new T.MeshPhongMaterial({color:0x242a65,shininess:66,specular:0x8799d8}));
  podium.position.y=-.11;
  const trim=new T.Mesh(new T.TorusGeometry(1.43,.036,8,48).rotateX(-PI/2),glow);
  const rim=new T.Mesh(new T.RingGeometry(1.16,1.19,48).rotateX(-PI/2),glow);
  const pulse=new T.Mesh(new T.RingGeometry(1.31,1.4,48).rotateX(-PI/2),
    new T.MeshBasicMaterial({color,depthWrite:false,transparent:true}));
  const shadow=new T.Mesh(new T.CircleGeometry(1,32).rotateX(-PI/2),
    new T.MeshBasicMaterial({color:0x0a0928,depthWrite:false,transparent:true,opacity:.63}));
  rim.position.y=.007; shadow.position.y=.012; pulse.position.y=.023;
  rig.add(podium,trim,rim,shadow,pulse);
  const stars=new T.InstancedMesh(new T.OctahedronGeometry(1),glow,14);
  const spark=new T.Object3D();
  stars.frustumCulled=false;
  stars.instanceMatrix.setUsage(T.DynamicDrawUsage);
  rig.add(stars);
  const shoulder=new T.Vector3(),axis=new T.Vector3(),tip=new T.Vector3();

  function pose(phase:number,reverse:boolean,time:number,still:boolean) {
    const idle=still?0:Math.sin(time*3.3)*.022;
    const power=Math.sin(PI*phase);
    const attack=still?0:power;
    const anticipation=attack*(1-smooth(phase,.09,.35));
    const recoil=attack*smooth(phase,.5,.65);
    const drive=still?0:smooth(phase,.13,.73)+recoil*.095-anticipation*.12;
    const reach=still?0:reverse?drive:1-drive;
    const rotation=reach-.5;
    const spring=attack*Math.sin(phase*PI*2);
    const height=1.74+idle+.105*attack-.085*spring;
    body.position.set(.23*rotation,height,-.06);
    body.rotation.set(-.04+spring*.055,.73*rotation,-rotation*.16-spring*.08,"YXZ");
    head.rotation.set(-.06+spring*.09,-rotation*.43,.09*spring);
    freeArm.rotation.x=-.24*attack;
    freeArm.rotation.z=.17*spring;
    for(let i=0;i<2;i++){
      const s=i?1:-1;
      const lift=.18*attack*Math.max(0,s*rotation*2);
      legs[i].position.set(s*.37,lift,.055-s*rotation*.32);
      legs[i].rotation.set(-lift,s*.28+rotation*.3,s*lift);
    }
    shadow.scale.set(.84-.08*attack,1,.52-.06*attack);
    body.updateMatrix();
    shoulder.set(-.49,-.85,.04).applyMatrix4(body.matrix);
    hand.position.set(-.99+reach*1.39,1.27+idle-.43*reach+.28*anticipation+.06*spring,
      .69+.29*reach+.33*attack);
    axis.subVectors(hand.position,shoulder);
    arm.position.lerpVectors(shoulder,hand.position,.5);
    arm.scale.set(.39,axis.length()+.19,.39);
    arm.quaternion.setFromUnitVectors(up,axis.normalize());
    const theta=-.59+2.44*reach+.13*spring;
    axis.set(Math.sin(theta),Math.cos(theta),.12+.14*attack).normalize();
    hand.quaternion.setFromUnitVectors(up,axis);
    hand.updateMatrix();
    trail.trace(hand.matrix,attack*(1-smooth(phase,.68,1)));
    haze.material.opacity=.2+power*.34;
    aura.material.opacity=.59+power*.2;
    pulse.visible=power>.03;
    pulse.scale.setScalar(still?.94:.34+phase*.93);
    pulse.material.opacity=power*.86;
    const burst=smooth(phase,.54,1);
    stars.visible=!still&&burst>0&&burst<1;
    if(stars.visible) {
      tip.copy(hand.position).addScaledVector(axis,1.37);
      for(let i=0;i<stars.count;i++){
        const a=2*PI*i/stars.count;
        const radius=burst*(i%2?.66:1.06);
        const r=.063*Math.sin(PI*burst);
        spark.position.set(tip.x+Math.cos(a)*radius,tip.y+Math.sin(a)*radius-.2*burst*burst,tip.z+.2*Math.cos(a*4));
        spark.rotation.z=a;
        spark.scale.set(r*(i%2?2:3.8),r,r);
        spark.updateMatrix();
        stars.setMatrixAt(i,spark.matrix);
      }
      stars.instanceMatrix.needsUpdate=true;
    }
  }

  function dispose() {
    rig.removeFromParent();
    const materials=new Set<T.Material>();
    rig.traverse(o=>{
      if(o instanceof T.Mesh){
        o.geometry.dispose();
        materials.add(o.material);
        if(o.material.map)o.material.map.dispose();
      }
    });
    stars.dispose();
    materials.forEach(m=>m.dispose());
  }
  return {rig,pose,dispose,player,color};
}

export function batonWorld(canvas:HTMLCanvasElement) {
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  renderer.setClearColor(0,0);
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-2,2,2,-2,.1,60);
  camera.position.set(0,6.2,30);camera.lookAt(0,1.58,0);
  const key=new T.DirectionalLight(0xfff3de,2);
  key.position.set(-3,6,5);
  const rim=new T.DirectionalLight(0xc980ff,2.8);
  rim.position.set(3,2,-3);
  scene.add(key,rim,new T.HemisphereLight(0xfffdff,0x7ca4ff,1.7));
  const actors:ReturnType<typeof performer>[]=[];
  let elapsed=0,samples=0,budget=2;
  return {
    layout(w:number,h:number,players:readonly BatonPlayer[],dt:number) {
      elapsed+=dt;samples++;
      if(elapsed>1.6) {
        const mean=elapsed/samples;
        budget=T.MathUtils.clamp(budget+(mean>.034?-.25:mean<.021?.25:0),1,2);
        samples=0;elapsed=0;
      }
      const dpr=Math.min(window.devicePixelRatio,budget,Math.sqrt(2400000/(w*h)));
      const width=Math.max(1,Math.round(w*dpr)),height=Math.max(1,Math.round(h*dpr));
      if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
      const size=Math.max(4.4*players.length,4.3*w/h);
      camera.left=-(camera.right=size/2);
      camera.bottom=-(camera.top=size*h/(2*w));
      camera.updateProjectionMatrix();
      while(actors.length>players.length)actors.pop()!.dispose();
      players.forEach((player,i)=>{
        let actor=actors[i];
        const color=batonColor(player,i);
        if(!actor||actor.player.id!==player.id||actor.player.avatar!==player.avatar||
          actor.player.avatarBase!==player.avatarBase||actor.color!==color) {
          actor?.dispose();
          actors[i]=actor=performer(player,color);
          scene.add(actor.rig);
        }
        actor.rig.position.x=size*((i+.5)/players.length-.5);
      });
    },
    pose(i:number,phase:number,reverse:boolean,time:number,still:boolean) {
      actors[i].pose(phase,reverse,time+i*.42,still);
    },
    render(){renderer.render(scene,camera);},
    dispose(){actors.forEach(a=>a.dispose());renderer.dispose();},
  };
}
