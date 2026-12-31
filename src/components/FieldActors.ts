import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { FieldFrame, FieldKind } from "@/game/fieldArena";
import { fieldColor } from "@/game/fieldStyle";
import type { TagLooks } from "@/game/protocol";
import { decodeStyle, styleColor } from "@/game/avatar";
import { animal, wardrobe, type Place } from "./TagCostume";
import { faceCanvas } from "./TagScene";

type Player = FieldFrame["players"][number];
const limit=64, columns=8, resolution=192;
const navy="#172550", ivory="#fff8df", gold="#ffbf34", steel="#91bde5";
const signs=[-1,1];

// 한 페이지에 최대 64명의 얼굴과 이름을 보관한다. 순위가 바뀌어도 각 참가자의 칸은 고정한다.
function atlas(scene:T.Scene) {
  const sheet=document.createElement("canvas");
  sheet.width=sheet.height=columns*resolution;
  const ctx=sheet.getContext("2d")!;
  const map=new T.CanvasTexture(sheet);
  map.colorSpace=T.SRGBColorSpace;
  map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  function write(slot:number,player:Player,avatar:string|null,team:string) {
    const x=slot%columns*resolution, y=Math.floor(slot/columns)*resolution;
    ctx.clearRect(x,y,resolution,resolution);
    ctx.drawImage(faceCanvas(avatar),x+34,y+2,124,124);
    ctx.fillStyle="#101d40ed";
    ctx.beginPath();ctx.roundRect(x+3,y+133,186,56,24);ctx.fill();
    ctx.strokeStyle=team;ctx.lineWidth=3;ctx.stroke();
    ctx.beginPath();ctx.arc(x+23,y+161,10,0,Math.PI*2);
    ctx.fillStyle=team;ctx.fill();
    ctx.fillStyle="#fff";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.font="900 30px Pretendard, sans-serif";
    ctx.fillText(player.name,x+106,y+162,137);
    map.needsUpdate=true;
  }
  function sprites(label:boolean) {
    const geo=label ? new T.PlaneGeometry(.94,.29) :
      new T.PlaneGeometry(1.28,1.01,12,10).translate(0,-.085,0);
    if(!label) {
      const v=geo.attributes.position;
      for(let i=0;i<v.count;i++) {
        const x=Math.max(0,Math.abs(v.getX(i))/1.77-.04);
        const y=Math.max(0,Math.abs(v.getY(i))/1.49-.04);
        v.setZ(i,1.31*(.04+Math.sqrt(Math.max(0,.46**2-x*x-y*y)))+.013);
      }
    }
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++) {
      const u=label?1+190*uv.getX(i):34+124*uv.getX(i);
      const v=label?2+60*uv.getY(i):66+124*uv.getY(i);
      uv.setXY(i,u/sheet.width,v/sheet.height);
    }
    const offsets=new T.InstancedBufferAttribute(new Float32Array(limit*2),2);
    offsets.setUsage(T.DynamicDrawUsage);
    geo.setAttribute("fieldUv",offsets);
    const mat=new T.MeshBasicMaterial({map,alphaTest:.44,fog:!label});
    mat.customProgramCacheKey=()=>label?"field-name":"field-face";
    mat.onBeforeCompile=shader=>{
      shader.vertexShader="attribute vec2 fieldUv;\n"+shader.vertexShader.replace(
        "#include <uv_vertex>", "#include <uv_vertex>\nvMapUv += fieldUv;");
      if(label)shader.vertexShader=shader.vertexShader.replace("#include <project_vertex>",`
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        float scaleTag = isPerspectiveMatrix(projectionMatrix) ? clamp(-mvPosition.z*.17,.56,1.8) : 1.;
        mvPosition.xy += position.xy * scaleTag;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    const mesh=new T.InstancedMesh(geo,mat,limit);
    mesh.frustumCulled=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return {
      mesh,
      add(slot:number,matrix:T.Matrix4) {
        offsets.setXY(mesh.count,(slot%columns)/columns,1-(1+Math.floor(slot/columns))/columns);
        mesh.setMatrixAt(mesh.count++,matrix);
      },
      upload(){offsets.needsUpdate=true;},
      dispose(){mesh.removeFromParent();mesh.dispose();geo.dispose();mat.dispose();},
    };
  }
  const faces=sprites(false), names=sprites(true);
  return {
    write,faces,names,
    dispose(){faces.dispose();names.dispose();map.dispose();},
  };
}

function equipment(kind:FieldKind, place:Place, team:string, phase:number, time:number) {
  place("round",ivory,0,0,0,.44,.41,.47);
  if(kind==="paint") {
    place("box",navy,0,.13,.32,.53,.45,1.03);
    place("box",team,0,.2,.31,.57,.34,.64);
    place("round",gold,0,.45,.26,.34,.19,.36);
    for(let i=0;i<3;i++){
      const a=i*2.094+time;
      place("round",ivory,.14*Math.cos(a),.15+.14*Math.sin(a),.93,.16,.16,.77);
    }
    place("ring",navy,0,.15,1.14,.59,.59,.58);
    if(phase>0)place("round",team,0,.15,1.42,.41*phase,.41*phase,.77*phase);
    return;
  }
  place("box",navy,0,.32,.08,.16,1.27,.17);
  place("box",team,0,.36,.08,.22,.26,.24);
  if(kind==="territory") {
    place("point",team,-.34,.78,.09,.53,.75,.1,Math.PI/2);
    place("round",gold,0,1.04,.08,.21,.21,.21);
  }else if(kind==="garden") {
    place("round",steel,0,.7,.08,.57,.56,.25);
    place("point",steel,0,1,.08,.52,.49,.24);
    place("round","#8ef23c",0,.63,.2,.24,.24,.09);
  }else if(kind==="fruit") {
    for(const s of signs)place("box",gold,(.25-.1*phase)*s,.78,.09,.14,.65,.16,s*(phase-.45));
    place("round","#ff4559",0,.88,.08,.4,.4,.44);
    place("round","#75d735",.08,1.11,.08,.17,.23,.13,-.75);
  }else{
    place("box",steel,0,.75,.08,.65,.27,.19);
    for(const s of signs)place("box",steel,.29*s,.93,.08,.15,.38,.18,-s*.23);
    place("box",gold,0,.73,.19,.32,.13,.07);
  }
}

function actorPage(scene:T.Scene) {
  const art=atlas(scene);
  const material=new T.MeshPhongMaterial({shininess:26,specular:0x323044});
  function batch(geometry:T.BufferGeometry,each:number,mat:T.Material=material) {
    const mesh=new T.InstancedMesh(geometry,mat,limit*each);
    mesh.count=0;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const star=new T.Shape(Array.from({length:10},(_,i)=>new T.Vector2(
    Math.sin(i*Math.PI/5),Math.cos(i*Math.PI/5)).multiplyScalar(i%2?.23:.5)));
  const shapes={
    hood:batch(new RoundedBoxGeometry(1,1,1,2,.46),1),
    round:batch(new T.SphereGeometry(.5,12,8),64),
    box:batch(new RoundedBoxGeometry(1,1,1,1,.1),32),
    point:batch(new T.ConeGeometry(.5,1,12),16),
    skirt:batch(new T.CylinderGeometry(.25,.5,1,12),5),
    ring:batch(new T.TorusGeometry(.39,.11,6,16),6),
    star:batch(new T.ExtrudeGeometry(star,{depth:1,bevelEnabled:false}).translate(0,0,-.5),5),
  };
  const shadowMat=new T.MeshBasicMaterial({color:0x10172e,transparent:true,opacity:.27,depthWrite:false});
  const tintMat=new T.MeshBasicMaterial();
  const shadow=batch(new T.CircleGeometry(.3,24).rotateX(-Math.PI/2),1,shadowMat);
  const marker=batch(new T.RingGeometry(.29,.342,32).rotateX(-Math.PI/2),1,tintMat);
  const batches=[...Object.values(shapes),shadow,marker];
  const all=[...batches,art.faces.mesh,art.names.mesh];
  const body=new T.Object3D(),head=new T.Object3D(),hand=new T.Object3D(),part=new T.Object3D(),tint=new T.Color();
  let parent=body;
  const place:Place=(shape,color,x,y,z,w,h,d,tilt=0)=>{
    const batch=shapes[shape];
    part.position.set(x,y,z);
    part.scale.set(w,h,d);
    part.rotation.z=tilt;
    part.updateMatrix();
    batch.setMatrixAt(batch.count,part.matrix.premultiply(parent.matrix));
    batch.setColorAt(batch.count++,tint.set(color));
  };
  const dress:Place=(shape,color,x,y,z,w,h,d,tilt)=>{
    parent=y>.55&&Math.abs(x)<.99?head:body;
    place(shape,color,x,y,z,w,h,d,tilt);
  };
  return {
    begin(){for(const mesh of all)mesh.count=0;},
    write:art.write,
    draw(slot:number,a:Actor,kind:FieldKind,phase:number,time:number) {
      const step=Math.sin(a.stride)*a.walk;
      const lift=Math.abs(step)*.039;
      const scale=.344;
      body.position.set(a.x,.757+lift,a.y);
      body.rotation.set(0,Math.PI-a.angle,.044*step,"YXZ");
      body.scale.setScalar(scale);
      body.updateMatrix();
      head.rotation.set(-a.pitch*.43,0,-step*.027);
      head.updateMatrix();
      head.matrix.premultiply(body.matrix);
      art.faces.add(slot,head.matrix);
      art.names.add(slot,part.matrix.makeTranslation(a.x,1.5+lift,a.y));
      shadow.setMatrixAt(shadow.count++,part.matrix.makeTranslation(a.x,.022,a.y));
      marker.setMatrixAt(marker.count,part.matrix.makeTranslation(a.x,.025,a.y));
      marker.setColorAt(marker.count++,tint.set(a.team));
      parent=body;
      place("round",a.fabric,0,-1.12,-.14,1.11,1.41,.95);
      place("box",navy,0,-1.39,-.1,1.04,.22,.82);
      place("box",a.team,0,-1.32,-.12,1.09,.18,.86);
      for(const s of signs){
        const y=-1.89+Math.max(0,s*step)*.2-lift/scale;
        place("round",a.fabric,s*.31,y+.25,.05+s*step*.2,.44,.73,.51);
        place("round",ivory,s*.31,y,.09+s*step*.36,.51,.49,.7);
        place("round",a.team,s*.31,y-.16,.1+s*step*.36,.53,.21,.71);
      }
      place("round",a.fabric,.64,-.95,.05+step*.13,.43,.78,.5,.46);
      if(a.style.item==="none")place("round",ivory,.79,-1.13,.21+step*.23,.39,.39,.4);
      place("round",a.fabric,-.65,-.88,.16,.46,.57,.73,-.3);
      parent=head;
      animal(a.style.suit,step,place);
      wardrobe(a.style,a.fabric,step,dress);
      parent=hand;
      hand.position.set(-.74,-.87+step*.045,.52-phase*.13);
      hand.rotation.set(-a.pitch+(kind==="paint"?-.11*phase:1.35*phase),0,.16+phase*.11);
      hand.updateMatrix();
      hand.matrix.premultiply(body.matrix);
      equipment(kind,place,a.team,phase,time);
    },
    finish(){
      for(const mesh of all){
        mesh.visible=mesh.count>0;
        if(!mesh.visible)continue;
        for(const attr of [mesh.instanceMatrix,mesh.instanceColor])if(attr){
          attr.clearUpdateRanges();
          attr.addUpdateRange(0,mesh.count*attr.itemSize);
          attr.needsUpdate=true;
        }
      }
      art.faces.upload();art.names.upload();
    },
    dispose(){
      for(const mesh of batches){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();}
      art.dispose();material.dispose();shadowMat.dispose();tintMat.dispose();
    },
  };
}

type Actor = {
  slot:number; x:number; y:number; angle:number; pitch:number; walk:number; stride:number;
  style:ReturnType<typeof decodeStyle>; fabric:string; team:string;
  look?:TagLooks[string]; name:string; side:number; seen:number;
};

export function fieldActors(scene:T.Scene) {
  const pages:ReturnType<typeof actorPage>[]=[];
  const actors=new Map<string,Actor>();
  const free:number[]=[];
  let size=0, tick=0, clock=0, sample=-1, ahead=0;
  return {
    update(frame:FieldFrame,looks:TagLooks,hideId:string|undefined,dt:number) {
      for(const page of pages)page.begin();
      tick++;
      const seconds=T.MathUtils.clamp(dt,0,.1);
      clock+=seconds;
      // 서버 틱 사이에서도 팔의 동작을 이어간다. 수신이 정지하면 한 틱 이상 앞서지 않는다.
      ahead=sample===frame.time?Math.min(100,ahead+seconds*1000):0;
      sample=frame.time;
      const follow=1-Math.exp(-seconds*17);
      const me=hideId?frame.players.find(p=>p.id===hideId):undefined;
      for(const p of frame.players){
        if(p.id===hideId)continue;
        const look=looks[p.id];
        let a=actors.get(p.id);
        if(!a||a.name!==p.name||a.side!==p.side||a.look?.avatar!==look?.avatar||a.look?.avatarBase!==look?.avatarBase){
          const slot=a?.slot??free.pop()??size++;
          const style=decodeStyle(look?.avatarBase);
          a={slot,x:p.x,y:p.y,angle:p.angle,pitch:p.pitch,walk:0,stride:0,style,fabric:styleColor(style),
            team:fieldColor(p.side),look,name:p.name,side:p.side,seen:tick};
          actors.set(p.id,a);
          const page=Math.floor(slot/limit);
          if(!pages[page])pages[page]=actorPage(scene);
          pages[page].write(slot%limit,p,look?.avatar??null,a.team);
        }
        a.seen=tick;
        const dx=p.x-a.x,dy=p.y-a.y,distance=Math.hypot(dx,dy);
        const smooth=distance>2?1:follow;
        a.x+=dx*smooth;
        a.y+=dy*smooth;
        a.angle+=Math.atan2(Math.sin(p.angle-a.angle),Math.cos(p.angle-a.angle))*follow;
        a.pitch+=(p.pitch-a.pitch)*follow;
        a.walk+=(Math.min(1,distance*5)-a.walk)*follow;
        a.stride+=Math.min(.28,distance*smooth)*9.25;
        if(me && Math.hypot(a.x-me.x,a.y-me.y)<.65)continue;
        const age=p.actionAt>0?Math.max(0,frame.time+ahead-p.actionAt):Infinity;
        const span=frame.field==="paint"?150:340;
        const phase=age<span?Math.sin((age/span*.85+.15)*Math.PI):0;
        pages[Math.floor(a.slot/limit)].draw(a.slot%limit,a,frame.field,phase,clock*(phase?15:0));
      }
      for(const [id,a] of actors)if(a.seen!==tick){free.push(a.slot);actors.delete(id);}
      for(const page of pages)page.finish();
    },
    dispose(){
      for(const page of pages)page.dispose();
      pages.length=0;actors.clear();free.length=0;size=0;
    },
  };
}
