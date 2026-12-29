import type {RaceWeather} from "@/game/drive";
import {makeFinish} from "./RaceFinish";
import {raceResolution} from "./raceResolution";
import * as T from "three";
import {GAP,roadRow,type DriveFrame} from "@/game/drive";
import type {TagLooks} from "@/game/protocol";
import {createKart} from "./DriveKart";

type Car=DriveFrame["players"][number];
export type RaceView={car:Car;rivals:Car[];looks:TagLooks};
const laneWidth=3.65;
const bend=(s:number)=>14*Math.sin(s*.023)+4*Math.sin(s*.046);
const slope=(s:number)=>1.25*Math.sin(s*.04);
const yaw=(s:number)=>-Math.atan((bend(s+1)-bend(s-1))*.5);

// 좌표 원점을 주행 차량에 두어 장시간 달려도 정밀도를 유지한다.
function locate(obj:T.Object3D,d:number,s:number,x:number,y=0){
  const a=yaw(s);
  obj.position.set(bend(s)-bend(d)+x*Math.cos(a),slope(s)-slope(d)+y,d-s-x*Math.sin(a));
  obj.rotation.set(Math.atan((slope(s+1)-slope(s-1))*.5),a,0,"YXZ");
}

function pavement(weather:RaceWeather){
  const c=document.createElement("canvas");c.width=1024;c.height=1024;
  const g=c.getContext("2d")!;
  const asphalt=g.createLinearGradient(0,0,1024,0);
  asphalt.addColorStop(0,"#485365");asphalt.addColorStop(.52,"#717782");asphalt.addColorStop(1,"#545d71");
  g.fillStyle=asphalt;g.fillRect(0,0,1024,1024);
  const pixels=g.getImageData(0,0,1024,1024);
  for(let i=0;i<pixels.data.length;i+=4){
    const n=(Math.random()-.5)*18;
    for(let j=0;j<3;j++)pixels.data[i+j]+=n;
  }
  g.putImageData(pixels,0,0);
  if(weather!=="sun"){
    g.fillStyle=weather==="snow"?"#dcedffe0":"#0c2039a8";
    g.fillRect(0,0,1024,1024);
    for(let i=0;i<2600;i++){
      g.fillStyle=i%2?"#ccedff20":"#14284b0d";
      g.fillRect(Math.random()*1024,Math.random()*1024,weather==="snow"?7:38,Math.random()*4);
    }
  }
  for(const x of [179,512,845])for(const side of [-1,1]){
    const a=x+side*76;
    const line=g.createLinearGradient(a-27,0,a+27,0);
    line.addColorStop(0,"transparent");line.addColorStop(.5,weather==="snow"?"#35496d99":"#11172d38");line.addColorStop(1,"transparent");
    g.fillStyle=line;g.fillRect(a-27,0,54,1024);
  }
  g.fillStyle=weather==="snow"?"#324671":"#fffcea";
  for(const x of [345,679])g.fillRect(x-5,50,10,550);
  g.fillStyle="#ffc548";for(const x of [17,997])g.fillRect(x,0,10,1024);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  map.wrapT=T.RepeatWrapping;map.anisotropy=8;
  return map;
}

export function mountDriveWorld(canvas:HTMLCanvasElement,seed:number,weather:RaceWeather){
  const context=canvas.getContext("webgl2",{alpha:true,antialias:true});
  if(!context)return;
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true,alpha:true});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.1,210);
  const finish=makeFinish(scene,false);
  scene.fog=new T.FogExp2(weather==="rain"?0x7292ac:weather==="snow"?0xdceafa:0xc5eeff,weather==="sun"?.012:.018);
  scene.add(new T.HemisphereLight(0xfffaff,0x94aed9,1.75));
  const sun=new T.DirectionalLight(weather==="sun"?0xffeed5:0xd3ecff,weather==="rain"?1.15:2.25);
  sun.position.set(7,10,-4);scene.add(sun);
  const pose=new T.Object3D(),box=new T.BoxGeometry(),color=new T.Color();
  const blocks=new T.InstancedMesh(box,new T.MeshStandardMaterial({roughness:.67}),1400);
  blocks.frustumCulled=false;scene.add(blocks);
  const road=new T.PlaneGeometry(1,1,1,100);
  const map=pavement(weather);
  const surface=new T.Mesh(road,new T.MeshBasicMaterial({map,side:T.DoubleSide}));
  if(weather==="rain"){
    surface.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <map_fragment>",`
        #include <map_fragment>
        float streak=sin(vMapUv.y*117.+sin(vMapUv.y*32.));
        float wet=pow(max(0.,1.-abs(vMapUv.x-.68+streak*.023)*3.),3.);
        diffuseColor.rgb+=vec3(.14,.19,.24)*wet*(.65+.35*streak);
      `);
    };
  }
  surface.frustumCulled=false;scene.add(surface);
  const pos=road.attributes.position;
  const shadowCanvas=document.createElement("canvas");shadowCanvas.width=shadowCanvas.height=128;
  const g=shadowCanvas.getContext("2d")!;
  const grad=g.createRadialGradient(64,64,5,64,64,64);
  grad.addColorStop(0,"#101125ef");grad.addColorStop(.63,"#101125b9");grad.addColorStop(1,"transparent");
  g.fillStyle=grad;g.fillRect(0,0,128,128);
  const shadowMap=new T.CanvasTexture(shadowCanvas);
  const shade=new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false});
  const plane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
  function shadow(w:number,h:number){
    const mesh=new T.Mesh(plane,shade);mesh.scale.set(w,1,h);return mesh;
  }
  const orange=new T.MeshStandardMaterial({color:0xff4814});
  const white=new T.MeshStandardMaterial({color:0xfff7db});
  const gold=new T.MeshBasicMaterial({color:0xffea31});
  const blue=new T.MeshStandardMaterial({color:0x068cff,emissive:0x0837ab});
  const shield=new T.Mesh(new T.SphereGeometry(1.92,24,14),new T.MeshBasicMaterial({color:0x5bfaff,transparent:true,opacity:.27,depthWrite:false}));
  scene.add(shield);
  const label=document.createElement("canvas");label.width=label.height=128;
  const ink=label.getContext("2d")!;
  ink.fillStyle="#6934ce";ink.fillRect(0,0,128,128);
  ink.strokeStyle="#ffe87b";ink.lineWidth=10;ink.strokeRect(4,4,120,120);
  ink.font="900 103px Arial";ink.fillStyle="#fff";ink.textAlign="center";ink.fillText("?",64,101);
  const texture=new T.CanvasTexture(label);texture.colorSpace=T.SRGBColorSpace;
  const mystery=new T.MeshBasicMaterial({map:texture});
  const bolt=new T.Shape();
  bolt.moveTo(.08,.63);for(const [x,y] of [[-.39,-.05],[-.08,-.05],[-.2,-.62],[.4,.11],[.08,.11],[.23,.63]])bolt.lineTo(x,y);
  // The lead edge of each pad sits exactly on the server crossing plane.
  const pad=document.createElement("canvas");pad.width=256;pad.height=512;
  const paint=pad.getContext("2d")!;
  const glow=paint.createLinearGradient(0,0,256,0);
  for(const [offset,color] of [[0,"#70ffff"],[.06,"#0870fd"],[.5,"#093fbb"],[.94,"#0870fd"],[1,"#70ffff"]] as const)
    glow.addColorStop(offset,color);
  paint.fillStyle=glow;paint.fillRect(0,0,256,512);
  paint.strokeStyle="#a2ffff";paint.lineWidth=6;paint.strokeRect(5,5,246,502);
  for(let j=0;j<3;j++){
    paint.beginPath();paint.moveTo(24,144+j*148);paint.lineTo(128,59+j*148);paint.lineTo(232,144+j*148);
    paint.strokeStyle=j===2?"#fff583":"#e1ffff";paint.lineWidth=36;paint.stroke();
  }
  const arrows=new T.CanvasTexture(pad);arrows.colorSpace=T.SRGBColorSpace;arrows.anisotropy=8;
  const padMaterial=new T.MeshBasicMaterial({map:arrows});
  const padGeometry=new T.PlaneGeometry(3.46,4.4).rotateX(-Math.PI/2);
  const items=Array.from({length:4},()=>{
    const cone=new T.Group(),boost=new T.Group();
    const foot=new T.Mesh(box,orange);foot.scale.set(1.45,.16,1.45);foot.position.y=.1;cone.add(foot,shadow(2.4,2.3));
    for(let i=0;i<5;i++){
      const band=new T.Mesh(new T.CylinderGeometry(.55-i*.11,.66-i*.11,.36,24),i%2?white:orange);
      band.position.y=.35+i*.36;cone.add(band);
    }
    const coin=new T.Group();
    const rim=new T.Mesh(new T.TorusGeometry(.87,.09,10,36),white);
    const disc=new T.Mesh(new T.CylinderGeometry(.85,.85,.2,32),blue);disc.rotation.x=Math.PI/2;
    const icon=new T.Mesh(new T.ExtrudeGeometry(bolt,{depth:.08,bevelSize:.025,bevelThickness:.02,bevelSegments:2}),gold);
    icon.position.z=.12;coin.add(rim,disc,icon);boost.add(coin,shadow(2.2,1.65));scene.add(cone,boost);
    const crate=new T.Mesh(box,mystery);crate.scale.setScalar(1.5);scene.add(crate);
    const zone=new T.Mesh(padGeometry,padMaterial);
    scene.add(zone);
    return {cone,boost,coin,crate,zone};
  });
  type Vehicle={kart:ReturnType<typeof createKart>;shade:T.Mesh;lane:number;distance:number;steer:number;slide:number;look:TagLooks[string];main:boolean;name:HTMLSpanElement};
  const cars=new Map<string,Vehicle>();
  function remove(v:Vehicle){
    scene.remove(v.kart.root,v.shade);v.kart.dispose();v.name.remove();
  }
  let index=0;
  function block(s:number,x:number,y:number,w:number,h:number,length:number,hex:number){
    locate(pose,d,s,x,y);pose.scale.set(w,h,length);pose.updateMatrix();
    blocks.setMatrixAt(index,pose.matrix);blocks.setColorAt(index++,color.setHex(hex));
  }
  const resolution=raceResolution();
  let sample:Car|undefined,received=0;
  let d=0,owner="",follow=0,boost=0,last=0;
  const projected=new T.Vector3();
  function draw({car,looks,rivals}:RaceView,now:number,w:number,h:number,reduced:boolean,finishGap:number){
    const dt=Math.min(100,now-last);last=now;
    const smooth=1-Math.exp(-dt/65);
    if(owner!==car.id){d=car.distance;follow=car.x;owner=car.id;}
    if(sample!==car){sample=car;received=now;}
    const lead=Math.min(.1,Math.max(0,now-received)*.001);
    d+=(car.distance+car.speed*lead-d)*smooth;
    const ratio=resolution(w,h,dt);
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
    follow+=(car.x-follow)*(1-Math.exp(-dt/115));
    boost+=((car.speed>25&&!reduced?1:0)-boost)*(1-Math.exp(-dt/205));
    camera.aspect=w/h;camera.fov=58+boost*4;camera.updateProjectionMatrix();
    locate(camera,d,d-8.6,follow*laneWidth*.86,4.95);
    camera.rotation.set(-.285+Math.atan((slope(d+12)-slope(d))/12),yaw(d+3),0,"YXZ");
    camera.updateMatrixWorld();
    // 급커브와 차선 전환이 겹쳐도 뒤 범퍼가 세로 화면 안에 들어오도록 보정한다.
    const lane=cars.get(car.id)?.lane??car.x;
    locate(pose,d,d,(lane+(car.x-lane)*smooth)*laneWidth,.45);
    projected.copy(pose.position).applyMatrix4(camera.matrixWorldInverse);
    const margin=Math.max(0,-projected.z*.49*camera.aspect-1.67);
    camera.translateX(projected.x-T.MathUtils.clamp(projected.x,-margin,margin));
    camera.updateMatrixWorld();
    const start=Math.floor(d/2)*2-14;
    index=0;
    for(let i=0;i<=100;i++){
      const s=start+i*2;
      for(const side of [-1,1]){
        locate(pose,d,s,side*5.62);
        const {x,y,z}=pose.position;
        pos.setXYZ(i*2+(side===1?1:0),x,y,z);
        if(i===100)continue;
        block(s+1,side*5.82,.06,.54,.24,2.37,s%4===0?0xff4428:0xfff4dc);
        block(s+1,side*6.12,.83,.17,.24,2.42,0xb3dbf4);
        block(s+1,side*6.12,.49,.13,.12,2.42,0x365483);
        if(s%4===0){
          block(s,side*6.1,.42,.24,1.22,.25,0x203c63);
          block(s,side*6.1,1.06,.26,.15,.27,0xffad25);
        }
        if(s%36===0){
          block(s,side*6.36,2.92,.18,6,.18,0x335481);
          block(s,side*5.49,5.91,1.95,.2,.32,0x254071);
          block(s,side*4.99,5.79,.99,.08,.3,0xfff6ca);
        }
      }
      if(s%90===0){
        for(const side of [-1,1]){
          block(s,side*6.45,4.5,.85,10,1.35,0xe8432c);
          block(s,side*6.45,7.1,.89,.55,1.39,0xfff3d2);
        }
        block(s,0,8.65,13.7,1.15,1.3,0xe8432c);
        for(let j=-8;j<=8;j++)block(s,j*.65,8.65,.49,.47,1.35,j%2?0x17233b:0xfff8da);
      }
    }
    pos.needsUpdate=true;map.repeat.y=200/12;map.offset.y=-(start+200)/12;
    blocks.count=index;blocks.instanceMatrix.needsUpdate=true;blocks.instanceColor!.needsUpdate=true;
    for(let i=0;i<items.length;i++){
      const row=Math.floor(car.distance/GAP)+i+1,{cone,turbo}=roadRow(seed,row);
      const item=items[i];
      const padRow=i===items.length-1?row-items.length:row;
      item.zone.visible=padRow>0;
      locate(item.zone,d,padRow*GAP+2.2,roadRow(seed,padRow).turbo*laneWidth,.082);
      locate(item.cone,d,row*GAP,cone*laneWidth,.035);
      locate(item.boost,d,row*GAP,turbo*laneWidth,.035);
      item.crate.visible=row%2===0;
      locate(item.crate,d,row*GAP,-(cone+turbo)*laneWidth,1.16);
      if(!reduced)item.crate.rotateY(now*.0017);
      item.coin.position.y=1.32+(reduced?0:Math.sin(now*.004)*.16);
      item.coin.rotation.y=reduced?0:Math.sin(now*.003)*.54;
    }
    const visible=[car,...rivals];
    for(const [id,v] of cars)if(!visible.some(p=>p.id===id)){remove(v);cars.delete(id);}
    for(const p of visible){
      const main=p===car,look=looks[p.id];
      let v=cars.get(p.id);
      if(!v||v.main!==main||v.look?.avatar!==look?.avatar||v.look?.avatarBase!==look?.avatarBase){
        if(v)remove(v);
        const name=document.createElement("span");name.textContent=p.name;
        name.style.cssText="position:absolute;transform:translate(-50%,-100%);background:#0a1d43da;color:white;padding:2px 6px;border-radius:9px;white-space:nowrap;font-size:12px;pointer-events:none";
        if(!main)canvas.parentElement?.append(name);
        v={kart:createKart(look,main),shade:shadow(3.55,4.4),distance:p.distance,lane:p.x,steer:0,slide:0,look,main,name};
        cars.set(p.id,v);scene.add(v.kart.root,v.shade);
      }
      const turn=T.MathUtils.clamp((p.x-v.lane)*2.6,-1,1);
      v.steer+=(turn-v.steer)*(1-Math.exp(-dt/82));
      v.slide+=(p.drift-v.slide)*(1-Math.exp(-dt/105));
      const steer=v.steer;
      v.lane+=(p.x-v.lane)*smooth;v.distance=main?d:v.distance+(p.distance+p.speed*lead-v.distance)*smooth;
      const root=v.kart.root;
      locate(root,d,v.distance,v.lane*laneWidth,.035);
      root.rotateY(-v.slide*.82-steer*.46*(1-Math.abs(v.slide)));root.rotateZ(steer*.052);
      if(main){shield.visible=p.shieldMs>0;shield.position.copy(root.position);shield.position.y+=.9;}
      v.kart.update(v.distance,p.speed,steer,reduced?0:now*.001);
      locate(v.shade,d,v.distance,v.lane*laneWidth-.12,.055);
      if(!main){
        projected.copy(root.position);projected.y+=2.8;projected.project(camera);
        v.name.hidden=projected.z>1||projected.z<0||v.distance-d>48;
        v.name.style.left=(projected.x+1)*50+"%";v.name.style.top=(1-projected.y)*50+"%";
      }
    }
    finish.root.visible=finishGap<=120;
    if(finish.root.visible){
      locate(finish.root,d,d+finishGap,0);
    }
    renderer.render(scene,camera);
    projected.set(0,.42,1.35).applyMatrix4(cars.get(car.id)!.kart.root.matrixWorld).project(camera);
    return [(projected.x+1)*w/2,(1-projected.y)*h/2];
  }
  return {draw,dispose(){
    finish.dispose();
    cars.forEach(remove);
    arrows.dispose();padMaterial.dispose();
    shield.material.dispose();texture.dispose();mystery.dispose();
    scene.traverse(obj=>{if(obj instanceof T.Mesh)obj.geometry.dispose();});
    for(const obj of [map,shadowMap,shade,plane,orange,white,gold,blue,blocks,blocks.material,surface.material])obj.dispose();
    renderer.dispose();
  }};
}
