import * as T from "three";
import { fieldAim, fieldTarget, type FieldFrame } from "@/game/fieldArena";
import { fieldColor } from "@/game/fieldStyle";
import type { TagLooks } from "@/game/protocol";
import { fieldActors } from "./FieldActors";
import { buildFieldScenery } from "./FieldScenery";
import { fieldTiles } from "./FieldTiles";
import { fieldTool } from "./FieldTools";

export type AimControl = {angle:number; pitch:number; active:boolean; moving:boolean; chase:boolean};
type Player = FieldFrame["players"][number];

function radar(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const width = 210;
  canvas.width = canvas.height = width;
  return (frame: FieldFrame, me: Player, angle: number) => {
    const {field,size:n,owners,cells} = frame;
    const u = width / n;
    ctx.fillStyle = "#0d2143"; ctx.fillRect(0,0,width,width);
    for (let i=0; i<n*n; i++) {
      const value = cells[i];
      const goal = field==="territory" ? value && !owners[i] : field==="pipes" ? value===5 :
        field==="garden" ? value===1 : field==="fruit" && value;
      ctx.fillStyle = goal ? "#ffdb59" : owners[i] ? fieldColor(owners[i]) : "#345070";
      ctx.fillRect(i%n*u,Math.floor(i/n)*u,u-.6,u-.6);
    }
    for (const p of frame.players) {
      if(p.id===me.id) continue;
      ctx.beginPath(); ctx.arc(p.x*u,p.y*u,frame.players.length>20?3.8:5,0,Math.PI*2);
      ctx.fillStyle=fieldColor(p.side);ctx.strokeStyle="#061329";ctx.lineWidth=2;ctx.fill();ctx.stroke();
    }
    ctx.save();ctx.translate(me.x*u, me.y*u);ctx.rotate(angle);
    ctx.fillStyle="#ffffff44";ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-32,-56);ctx.lineTo(32,-56);ctx.fill();
    ctx.fillStyle="white";ctx.strokeStyle="#061329";ctx.lineWidth=3;ctx.beginPath();
    ctx.moveTo(0,-16);ctx.lineTo(11,11);ctx.lineTo(0,7);ctx.lineTo(-11,11);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
  };
}

// 분사 도중의 방울과 착탄 파편은 하나의 버퍼를 재사용한다.
function spray(scene:T.Scene) {
  const dots = new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({roughness:.28}),840);
  dots.frustumCulled=false;
  scene.add(dots);
  const pos = new T.Object3D(), color=new T.Color(), muzzle=new T.Vector3();
  return {
    update(frame:FieldFrame, camera:T.PerspectiveCamera, firstPerson:string|undefined, input:AimControl, now:number){
      let count=0;
      function drop(x:number,y:number,z:number,r:number) {
        if(count>=dots.instanceMatrix.count)return;
        pos.position.set(x,y,z);pos.scale.setScalar(r);pos.updateMatrix();
        dots.setMatrixAt(count,pos.matrix);dots.setColorAt(count++,color);
      }
      for (const p of frame.players) {
        const local=p.id===firstPerson;
        if(local ? !input.active : !p.actionAt || frame.time-p.actionAt>165)continue;
        const aim=local ? {...p,angle:input.angle,pitch:input.pitch} : p;
        const to=fieldAim(frame.size,aim);
        if(!to)continue;
        if(local)muzzle.set(.155,-.137,-.89).multiplyScalar(Math.min(1,camera.aspect/.92)).applyQuaternion(camera.quaternion).add(camera.position);
        else muzzle.set(p.x+.255*Math.cos(p.angle)+.54*Math.sin(p.angle),.525+.54*Math.sin(p.pitch),
          p.y+.255*Math.sin(p.angle)-.54*Math.cos(p.angle));
        color.set(fieldColor(p.side));
        for(let i=0;i<8;i++) {
          const t=(now*.0065+i/8)%1;
          const swell=Math.sin(t*Math.PI);
          drop(T.MathUtils.lerp(muzzle.x,to.x,t)+Math.sin(i*7+now*.01)*swell*.03,
            T.MathUtils.lerp(muzzle.y,to.height,t)+swell*.04,
            T.MathUtils.lerp(muzzle.z,to.y,t)+Math.cos(i*5+now*.01)*swell*.03,.012+.022*t);
          const phase=(now*.004+i*.33)%1;
          drop(to.x+Math.sin(i*4)*.27*phase,to.height+.24*Math.sin(phase*Math.PI),
            to.y+Math.cos(i*4)*.27*phase,.044*(1-phase));
        }
      }
      dots.count=count; dots.instanceMatrix.needsUpdate=true;
      if(dots.instanceColor)dots.instanceColor.needsUpdate=true;
    },
    dispose(){dots.geometry.dispose();dots.material.dispose();dots.dispose();}
  };
}

export function fieldWorld(canvas:HTMLCanvasElement, map:HTMLCanvasElement|null, frame:FieldFrame, playerId?:string) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"high-performance"});
  const {size,field} = frame;
  const scene=new T.Scene();
  const cam=new T.PerspectiveCamera(68,1,.025,180);
  const overhead=new T.OrthographicCamera(-1,1,1,-1,.05,180);
  overhead.position.set(size*.5,size*1.6+5,size*.82);
  overhead.lookAt(size*.5,0,size*.5);
  scene.add(cam);
  const scenery=buildFieldScenery(scene,size,field);
  const tiles=fieldTiles(scene,frame);
  const actors=fieldActors(scene);
  const tools=playerId ? fieldTool(cam,field) : null;
  const jet=field==="paint" ? spray(scene) : null;
  const sight=canvas.parentElement?.querySelector<HTMLElement>("[data-sight]");
  const projected=new T.Vector3();
  const paintRadar=map && radar(map);
  let width=0,height=0,stamp=0,radarStamp=0,x=0,z=0,walk=0;
  let active=false;
  let subject:string|undefined, bearing=0, elevation=0;
  const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
  function resize(){
    width=canvas.clientWidth;height=canvas.clientHeight;
    if(!width || !height)return;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2,Math.sqrt(2400000/(width*height))));
    renderer.setSize(width,height,false);
    const aspect=width/height;
    cam.aspect=aspect;
    cam.updateProjectionMatrix();
    const span=(size*.54+.42)*Math.max(1,1/aspect);
    overhead.left=-span*aspect;overhead.right=span*aspect;
    overhead.top=span;overhead.bottom=-span;
    overhead.updateProjectionMatrix();
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  return {
    draw(f:FieldFrame, looks:TagLooks, controls:AimControl, time:number, watchId?:string) {
      if(!width||!height)return;
      const dt=T.MathUtils.clamp((time-stamp)/1000,0,.1);stamp=time;
      const me=f.players.find(p=>p.id===(playerId??watchId));
      const watching=!playerId && !!me;
      const first=me && !watching && !controls.chase;
      let target=-1;
      if(me){
        const changed = subject!==me.id;
        subject=me.id;
        const ease = changed || motion.matches ? 1 : 1-Math.exp(-dt*9);
        if (watching) {
          const delta=me.angle-bearing;
          bearing+=Math.atan2(Math.sin(delta),Math.cos(delta))*ease;
          elevation+=(me.pitch-elevation)*ease;
        }
        const angle=watching?bearing:controls.angle;
        const pitch=watching?elevation:controls.pitch;
        const moving=controls.moving;
        const k=changed||!active||Math.hypot(me.x-x,me.y-z)>2 ? 1 : 1-Math.exp(-dt*24);
        x+=(me.x-x)*k;z+=(me.y-z)*k;active=true;
        const look={...me,angle,pitch};
        target=fieldTarget(f,look);
        walk+=((moving?1:0)-walk)*(1-Math.exp(-dt*10));
        const bob=motion.matches?0:walk*Math.sin(time*.015)*.014;
        cam.position.set(x,.83+bob,z);cam.rotation.set(pitch,-angle,0,"YXZ");
        if(controls.chase||watching){
          const backX=-Math.sin(angle),backZ=Math.cos(angle);
          const margin=(pos:number,dir:number)=>dir>0?(size-pos-.085)/dir:dir<0?(.085-pos)/dir:Infinity;
          const behind=Math.max(.08,Math.min(watching?3.65:2.45,margin(x,backX),margin(z,backZ)));
          const shoulder=Math.min(.8,behind*.46)*Math.min(1,cam.aspect);
          cam.position.set(T.MathUtils.clamp(x+behind*backX+shoulder*Math.cos(angle),.08,size-.08),(watching?2.62:2.02)+bob,
            T.MathUtils.clamp(z+behind*backZ+shoulder*Math.sin(angle),.08,size-.08));
          const point=field==="paint" ? fieldAim(size,look):null;
          // 어깨 시점에서는 몸을 화면 아래에 유지하고 실제 탄착점을 화면에 투영한다.
          const focus=Math.min(2.1,behind*.82);
          cam.lookAt(x-backX*focus,.43+Math.sin(pitch)*.84,z-backZ*focus);
          if(sight && point){
            cam.updateMatrixWorld();
            projected.set(point.x,point.height,point.y).project(cam);
            sight.style.left=50*(1+projected.x)+"%";
            sight.style.top=50*(1-projected.y)+"%";
          }
          if(sight)sight.hidden=!point;
        }else if(sight && sight.style.left){
          sight.style.left=sight.style.top="";
          sight.hidden=false;
        }else if(sight?.hidden){
          sight.hidden=false;
        }
        if(time-radarStamp>75){paintRadar?.(f,me,angle);radarStamp=time;}
        if(first)tools?.update(time,moving,controls.active,fieldColor(me.side));
      }
      if(!me)subject=undefined;
      cam.visible=!!first;
      actors.update(f,looks,first?me.id:undefined,dt);
      scenery.update(time);
      tiles.update(f,target,time);
      jet?.update(f,cam,first?me.id:undefined,controls,time);
      renderer.render(scene,playerId || watching ? cam : overhead);
      return target;
    },
    dispose(){
      observer.disconnect();tools?.dispose();jet?.dispose();tiles.dispose();actors.dispose();scenery.dispose();renderer.dispose();
    }
  };
}
