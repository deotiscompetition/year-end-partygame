import type {RaceWeather} from "@/game/drive";
import {makeFinish} from "./RaceFinish";
import {raceResolution} from "./raceResolution";
import * as T from "three";
import {flightRow,GAP} from "@/game/drive";
import {createCanyon,canyonX,riverY} from "./FlightCanyon";
import {createPlane} from "./DriveKart";
import type {RaceView,RivalLabel} from "./DriveWorld";

export function mountFlightWorld(canvas:HTMLCanvasElement,seed:number,weather:RaceWeather){
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,1,.1,180);
  const finish=makeFinish(scene,true);
  scene.fog=new T.FogExp2(weather==="rain"?0x798fa6:0xc3e1f7,weather==="sun"?.011:.018);
  // Extend the panorama below the horizon so it also fills the reflected sky.
  const sky=document.createElement("canvas");sky.width=1774;sky.height=2218;
  const ctx=sky.getContext("2d")!;
  ctx.fillStyle="#a3d7ef";ctx.fillRect(0,0,sky.width,sky.height);
  const skyMap=new T.CanvasTexture(sky);skyMap.colorSpace=T.SRGBColorSpace;scene.background=skyMap;
  const mountain=new Image();
  mountain.onload=()=>{
    ctx.filter=weather==="rain"?"grayscale(75%) brightness(55%)":weather==="snow"?"saturate(50%) brightness(120%)":"none";
    ctx.drawImage(mountain,0,0,1774,887);
    const fade=ctx.createLinearGradient(0,355,0,824);
    fade.addColorStop(0,"#accfe500");fade.addColorStop(.48,"#acd6f291");fade.addColorStop(1,"#a3d7ef");
    ctx.fillStyle=fade;ctx.fillRect(0,355,1774,532);
    skyMap.needsUpdate=true;
  };
  mountain.src="/flight-sky.webp";
  const canyon=createCanyon(scene,seed,weather);
  const sun=new T.DirectionalLight(weather==="sun"?0xfff4de:0xd9efff,weather==="rain"?1:2.4);
  sun.position.set(8,12,3);scene.add(sun,new T.HemisphereLight(0xfffaf1,0x829cc8,1.24));
  const pose=new T.Object3D(),projected=new T.Vector3();
  const amber=new T.MeshStandardMaterial({color:0xffae09,emissive:0x9c4500});
  const light=new T.MeshBasicMaterial({color:0xfffee4});
  const danger=new T.MeshPhongMaterial({color:0xff2245});
  const dark=new T.MeshPhongMaterial({color:0x2b193e});
  const course=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),44);
  course.frustumCulled=false;scene.add(course);
  const tint=new T.Color();
  function panel(x:number,y:number,z:number,width:number,height:number,depth:number,color:number,angle=0){
    pose.position.set(x,y,z);pose.rotation.z=angle;pose.scale.set(width,height,depth);pose.updateMatrix();
    course.setMatrixAt(course.count,pose.matrix);
    course.setColorAt(course.count++,tint.setHex(color));
  }
  const red=0xe83320,ivory=0xfff5d7,navy=0x233854;
  const stamp=document.createElement("canvas");stamp.width=stamp.height=128;
  const ink=stamp.getContext("2d")!;
  ink.filter="blur(7px)";ink.fillStyle="#081627";
  ink.fillRect(10,47,108,23);ink.fillRect(50,20,28,86);ink.fillRect(36,92,56,12);
  const shadowMap=new T.CanvasTexture(stamp);
  const shadow=new T.Mesh(new T.PlaneGeometry(7,5).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.42,depthWrite:false}));
  scene.add(shadow);
  const flash=new T.Shape();
  flash.moveTo(.12,.6);flash.lineTo(-.39,-.06);flash.lineTo(-.06,-.06);
  flash.lineTo(-.18,-.58);flash.lineTo(.39,.12);flash.lineTo(.08,.12);flash.closePath();
  const mark=new T.ShapeGeometry(flash);
  const medallion=new T.CircleGeometry(.73,32);
  const badge=new T.MeshBasicMaterial({color:0x0364eb});
  const gates=Array.from({length:4},()=>{
    const ring=new T.Group(),mine=new T.Group();
    ring.add(new T.Mesh(new T.TorusGeometry(2.42,.26,12,56),amber),
      new T.Mesh(new T.TorusGeometry(2.14,.075,8,56),light));
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      const bead=new T.Mesh(new T.OctahedronGeometry(.34),light);
      bead.position.set(2.42*Math.cos(a),2.42*Math.sin(a),.18);ring.add(bead);
      const spike=new T.Mesh(new T.ConeGeometry(.29,.82,8),danger);
      spike.position.set(-1.29*Math.sin(a),1.29*Math.cos(a),0);spike.rotation.z=a;mine.add(spike);
    }
    mine.add(new T.Mesh(new T.IcosahedronGeometry(1.1,1),dark));
    for(const angle of [-.785,.785]){
      const bar=new T.Mesh(new T.BoxGeometry(.25,1.38,.12),light);
      bar.position.z=1.08;bar.rotation.z=angle;mine.add(bar);
    }
    mine.add(new T.Mesh(new T.TorusGeometry(1.06,.12,8,24),danger));
    const sign=new T.Group();
    const bolt=new T.Mesh(mark,light);bolt.position.z=.02;
    sign.add(new T.Mesh(medallion,badge),bolt);
    scene.add(sign,ring,mine);return {ring,mine,sign};
  });
  const bubble=new T.Mesh(new T.SphereGeometry(2.75,24,14),new T.MeshBasicMaterial({color:0x69ffff,transparent:true,opacity:.28,depthWrite:false}));
  scene.add(bubble);
  type Pilot={plane:ReturnType<typeof createPlane>;x:number;y:number;d:number;main:boolean;bank:number;pitch:number;seen:number;look:RaceView["looks"][string]};
  const pilots=new Map<string,Pilot>();
  const labelPosition=new T.Vector3();
  let frame=0;
  let d=0,last=0,owner="",cx=0,cy=0,roll=0,zoom=0,stampTime=0;
  let sample:RaceView["car"]|undefined;
  const clamp=T.MathUtils.clamp;
  const resolution=raceResolution();
  function draw({car,rivals,looks}:RaceView,now:number,w:number,h:number,reduced:boolean,finishGap:number,label?:RivalLabel){
    const dt=Math.min(100,now-last),blend=1-Math.exp(-dt/62);
    last=now;
    if(sample!==car){sample=car;stampTime=now;}
    // Limit extrapolation to one network frame, even on a stalled connection.
    const lead=clamp(now-stampTime,0,105)*.001;
    const vx="vx" in car?Number(car.vx)||0:0;
    const vy="vy" in car?Number(car.vy)||0:0;
    const x=clamp(car.x+vx*lead,-1,1),y=clamp(car.altitude+vy*lead,-1,1);
    if(owner!==car.id){owner=car.id;d=car.distance;cx=x;cy=y;roll=0;}
    d+=(car.distance+car.speed*lead-d)*blend;
    const follow=1-Math.exp(-dt/108);
    cx+=(x-cx)*follow;cy+=(y-cy)*follow;
    roll+=((reduced?0:vx*.023)-roll)*follow;
    zoom+=((car.boostMs&&!reduced?6:0)-zoom)*(1-Math.exp(-dt/220));
    const scale=resolution(w,h,dt);
    const pw=Math.round(w*scale),ph=Math.round(h*scale);
    if(canvas.width!==pw||canvas.height!==ph)renderer.setSize(pw,ph,false);
    camera.aspect=w/h;camera.fov=58+zoom;camera.updateProjectionMatrix();
    const origin=canyonX(d);
    const ahead=(s:number)=>canyonX(s)-origin;
    const heading=Math.atan(ahead(d+21)/21);
    skyMap.repeat.x=Math.min(1,w/h*1.25);
    skyMap.repeat.y=Math.min(1,.8*h/w);
    skyMap.offset.y=(1-skyMap.repeat.y)*.78;
    skyMap.offset.x=(1-skyMap.repeat.x)*(.5+heading*.55+roll*.12);
    camera.position.set(cx*4.65-13*Math.tan(heading),7.15+cy*3.8,13);
    camera.rotation.set(-.273,-heading,-roll,"YXZ");
    camera.updateMatrixWorld();
    course.count=0;
    canyon.draw(d,reduced?0:now*.001);

    gates.forEach(({ring,mine,sign},i)=>{
      const row=Math.floor(car.distance/GAP)+i+1;
      const target=flightRow(seed,row);
      const center=ahead(row*GAP);
      ring.position.set(center+target.ring*5,target.altitude*4,d-row*GAP);
      sign.position.copy(ring.position);sign.position.y+=2.92;sign.position.z+=.29;
      mine.position.set(center+target.hazard*5,target.hazardAltitude*4,d-row*GAP);
      const x=center+target.wall*5,y=target.wallAltitude*4,z=d-row*GAP;
      panel(x,y,z,4.2,3.3,.56,navy);
      panel(x,y,z+.3,3.96,3,.08,red);
      for(let j=-2;j<=2;j++)panel(x+j*.73,y,z+.36,.31,1.92,.07,ivory,-.39);
      for(const side of [-1,1]){
        panel(x,y+side*1.29,z+.36,3.96,.21,.07,navy);
        panel(x+side*1.81,y+1.61,z,.31,.36,.34,0xffbc12);
      }
      ring.rotation.z=reduced?0:now*.001;
      mine.rotation.z=reduced?0:.18*Math.sin(now*.004);
    });
    course.instanceMatrix.needsUpdate=true;course.instanceColor!.needsUpdate=true;
    frame++;
    for(let i=-1;i<rivals.length;i++){
      const p=i<0?car:rivals[i];
      const main=p===car,look=looks[p.id];
      let v=pilots.get(p.id);
      if(!v||v.main!==main||v.look?.avatar!==look?.avatar||v.look?.avatarBase!==look?.avatarBase){
        v?.plane.dispose();
        v={plane:createPlane(look,main),main,bank:0,pitch:0,x:p.x,y:p.altitude,d:p.distance,seen:frame,look};
        scene.add(v.plane.root);pilots.set(p.id,v);
      }
      v.seen=frame;
      const sx="vx" in p?Number(p.vx)||0:0,sy="vy" in p?Number(p.vy)||0:0;
      const aheadD=p.distance+p.speed*lead;
      const curve=(canyonX(v.d+10)+canyonX(v.d-10)-2*canyonX(v.d))*.25;
      v.bank+=(clamp(sx*.34+curve,-1,1)-v.bank)*follow;
      v.pitch+=(clamp(sy*.115,-.32,.32)-v.pitch)*follow;
      const bank=v.bank,pitch=v.pitch;
      v.x+=(clamp(p.x+sx*lead,-1,1)-v.x)*blend;
      v.y+=(clamp(p.altitude+sy*lead,-1,1)-v.y)*blend;
      v.d+=(aheadD-v.d)*blend;
      const plane=v.plane.root;
      plane.position.set((main?0:ahead(v.d))+v.x*5,v.y*4+(reduced?0:.08*Math.sin(now*.003)),main?0:d-v.d);
      const recoil=reduced?0:Math.max(0,(p.slowMs??0)-700)/350;
      plane.rotation.set(pitch+recoil*.23,-Math.atan((canyonX(v.d+1)-canyonX(v.d-1))*.5)-bank*.24,-bank*.65+Math.sin(now*.044)*recoil*.23,"YXZ");
      v.plane.update(v.d,p.speed,bank,reduced?0:now*.001);
      if(main){
        shadow.position.set(v.x*5-.32,riverY+.04,1.4);
        shadow.material.opacity=.38-.14*v.y;
        shadow.rotation.y=plane.rotation.y;
        bubble.visible=p.shieldMs>0;bubble.position.copy(plane.position);
        projected.copy(plane.position).project(camera);
      }else if(v.d-d<=48){
        labelPosition.copy(plane.position);labelPosition.y+=1.88;
        label?.(p.name,labelPosition.project(camera),projected);
      }
    }
    for(const [id,v] of pilots)if(v.seen!==frame){v.plane.dispose();pilots.delete(id);}
    finish.root.visible=finishGap<=120;
    if(finish.root.visible){
      finish.root.position.set(ahead(d+finishGap),0,-finishGap);
      finish.root.rotation.y=-Math.atan((canyonX(d+finishGap+1)-canyonX(d+finishGap-1))*.5);
    }
    renderer.render(scene,camera);
    return [(projected.x+1)*w/2,(1-projected.y)*h/2];
  }
  return {draw,dispose(){
    finish.dispose();
    mountain.onload=null;skyMap.dispose();canyon.dispose();pilots.forEach(p=>p.plane.dispose());
    scene.traverse(obj=>{if(obj instanceof T.Mesh)obj.geometry.dispose();});
    for(const m of [badge,amber,light,danger,dark,bubble.material,course,course.material,shadow.material,shadowMap])m.dispose();
    renderer.dispose();
  }};
}
