import * as T from "three";
import {flightRow,GAP} from "@/game/drive";
import {createCanyon,canyonX,riverY} from "./FlightCanyon";
import {createPlane} from "./DriveKart";
import type {RaceView} from "./DriveWorld";

export function mountFlightWorld(canvas:HTMLCanvasElement,seed:number){
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(56,1,.1,180);
  scene.fog=new T.FogExp2(0xffecd2,.012);
  const canyon=createCanyon(scene,seed);
  const sun=new T.DirectionalLight(0xfff4de,2.4);
  sun.position.set(7,12,4);scene.add(sun,new T.HemisphereLight(0xfff5d4,0xb2c3ea,1.43));
  const clouds=new T.InstancedMesh(new T.SphereGeometry(1,12,8),new T.MeshLambertMaterial({color:0xe8faff}),60);
  clouds.frustumCulled=false;scene.add(clouds);
  const pose=new T.Object3D(),projected=new T.Vector3();
  const amber=new T.MeshStandardMaterial({color:0xffae09,emissive:0x9c4500});
  const light=new T.MeshBasicMaterial({color:0xfffee4});
  const danger=new T.MeshPhongMaterial({color:0xff2245});
  const dark=new T.MeshPhongMaterial({color:0x2b193e});
  const course=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),40);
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
    scene.add(ring,mine);return {ring,mine};
  });
  const bubble=new T.Mesh(new T.SphereGeometry(2.75,24,14),new T.MeshBasicMaterial({color:0x69ffff,transparent:true,opacity:.28,depthWrite:false}));
  scene.add(bubble);
  type Pilot={plane:ReturnType<typeof createPlane>;x:number;y:number;d:number;main:boolean};
  const pilots=new Map<string,Pilot>();
  let d=0,last=0,owner="",cx=0,cy=0;
  function draw({car,rivals,looks}:RaceView,now:number,w:number,h:number,reduced:boolean){
    const dt=Math.min(100,now-last),blend=1-Math.exp(-dt/62);
    last=now;
    if(owner!==car.id){owner=car.id;d=car.distance;cx=car.x;cy=car.altitude;}
    d+=(car.distance-d)*blend;
    cx+=(car.x-cx)*blend;cy+=(car.altitude-cy)*blend;
    const scale=Math.min(devicePixelRatio,2,Math.sqrt(1800000/(w*h)));
    const pw=Math.round(w*scale),ph=Math.round(h*scale);
    if(canvas.width!==pw||canvas.height!==ph)renderer.setSize(pw,ph,false);
    camera.aspect=w/h;camera.fov=58+(car.boostMs&&!reduced?4:0);camera.updateProjectionMatrix();
    const origin=canyonX(d);
    const ahead=(s:number)=>canyonX(s)-origin;
    const heading=Math.atan(ahead(d+21)/21);
    camera.position.set(cx*4.65-13*Math.tan(heading),7.15+cy*3.8,13);
    camera.rotation.set(-.273,-heading,0,"YXZ");
    camera.updateMatrixWorld();
    course.count=0;
    canyon.draw(d,reduced?0:now*.001);
    let count=0;
    for(let i=0;i<6;i++)for(const side of [-1,1]){
      const row=Math.floor(d/28)+i;
      const a=Math.sin(row*32+side);
      for(let j=0;j<5;j++){
        pose.rotation.z=0;
        pose.position.set(side*(18+5*a+j*2.5),17+a*6+Math.sin(j*4),d-row*28+j*1.2);
        pose.scale.set(3+j*.42,1.35+.75*Math.sin(j),3.6);
        pose.updateMatrix();clouds.setMatrixAt(count++,pose.matrix);
      }
    }
    clouds.instanceMatrix.needsUpdate=true;
    gates.forEach(({ring,mine},i)=>{
      const row=Math.floor(d/GAP)+i+1;
      const target=flightRow(seed,row);
      const center=ahead(row*GAP);
      ring.position.set(center+target.ring*5,target.altitude*4,d-row*GAP);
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
    const visible=[car,...rivals];
    for(const [id,p] of pilots)if(!visible.some(v=>v.id===id)){p.plane.dispose();pilots.delete(id);}
    for(const p of visible){
      const main=p===car;
      let v=pilots.get(p.id);
      if(!v||v.main!==main){
        v?.plane.dispose();
        v={plane:createPlane(looks[p.id],main),main,x:p.x,y:p.altitude,d:p.distance};
        scene.add(v.plane.root);pilots.set(p.id,v);
      }
      const bank=T.MathUtils.clamp((p.x-v.x)*2.3,-1,1);
      const pitch=T.MathUtils.clamp((p.altitude-v.y)*1.6,-.5,.5);
      v.x+=(p.x-v.x)*blend;v.y+=(p.altitude-v.y)*blend;v.d+=(p.distance-v.d)*blend;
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
      }
    }
    renderer.render(scene,camera);
    return [(projected.x+1)*w/2,(1-projected.y)*h/2];
  }
  return {draw,dispose(){
    canyon.dispose();pilots.forEach(p=>p.plane.dispose());
    scene.traverse(obj=>{if(obj instanceof T.Mesh)obj.geometry.dispose();});
    for(const m of [amber,light,danger,dark,bubble.material,clouds.material,clouds,course,course.material,shadow.material,shadowMap])m.dispose();
    renderer.dispose();
  }};
}
