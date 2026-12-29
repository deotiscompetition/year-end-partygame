import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { BlasterFrame } from "@/game/blaster";
import type { TagLooks } from "@/game/protocol";
import { decodeStyle, styleColor } from "@/game/avatar";
import { animal, wardrobe, type Place } from "./TagCostume";
import { faceCanvas } from "./TagScene";
import { weapon } from "./BlasterWeapon";
import { buildArena } from "./BlasterScenery";

type Pilot = BlasterFrame["players"][number];
const delta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function opponents(scene: T.Scene, maximum: number, walls: BlasterFrame["walls"]) {
  const obstacles = walls.map(w => new T.Box3(new T.Vector3(w.x,0,w.y),new T.Vector3(w.x+w.w,2.45,w.y+w.h)));
  const sight = new T.Ray(), contact = new T.Vector3();
  function blocked(x: number,z: number, distance: number) {
    sight.direction.set(x,0,z).normalize();
    return obstacles.some(w => sight.intersectBox(w,contact) && sight.origin.distanceToSquared(contact) < distance*distance);
  }
  const material = new T.MeshPhongMaterial({shininess:24,specular:0x303550});
  function pool(shape: T.BufferGeometry, perPlayer: number) {
    const mesh = new T.InstancedMesh(shape, material, maximum * perPlayer);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const star = Array.from({length:10},(_,i) => new T.Vector2(
    Math.sin(i*Math.PI/5), Math.cos(i*Math.PI/5)).multiplyScalar(i%2 ? .24 : .5));
  const parts = {
    round: pool(new T.SphereGeometry(.5,16,12),48),
    point: pool(new T.ConeGeometry(.5,1,10),16),
    hood: pool(new RoundedBoxGeometry(1,1,1,2,.35),1),
    box: pool(new T.BoxGeometry(),24),
    skirt: pool(new T.CylinderGeometry(.25,.5,1,12),4),
    ring: pool(new T.TorusGeometry(.39,.11,6,16),4),
    star: pool(new T.ExtrudeGeometry(new T.Shape(star),{depth:1,bevelEnabled:false}).translate(0,0,-.5),4),
  };
  const model = new T.Object3D(), pose = new T.Object3D(), tint = new T.Color();
  const place: Place = (kind,color,x,y,z,w,h,d,tilt=0) => {
    const mesh = parts[kind];
    pose.position.set(x,y,z); pose.scale.set(w,h,d);
    pose.rotation.z = tilt;
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count,pose.matrix.premultiply(model.matrix));
    mesh.setColorAt(mesh.count++,tint.set(color));
  };
  const shade=document.createElement("canvas");
  shade.width=shade.height=96;
  const ctx=shade.getContext("2d")!;
  const fade=ctx.createRadialGradient(48,48,0,48,48,48);
  fade.addColorStop(0,"#08072bed");fade.addColorStop(.48,"#1309358c");fade.addColorStop(1,"#15144300");
  ctx.fillStyle=fade;ctx.fillRect(0,0,96,96);
  const shadeMap=new T.CanvasTexture(shade);shadeMap.colorSpace=T.SRGBColorSpace;
  const shadows=new T.InstancedMesh(new T.PlaneGeometry(1.92,1.43).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:shadeMap,transparent:true,depthWrite:false}),maximum);
  shadows.frustumCulled=false;scene.add(shadows);
  const plane = new T.PlaneGeometry(1.23,1);
  function create(p: Pilot, look?: TagLooks[string]) {
    const faceMap = new T.CanvasTexture(faceCanvas(look?.avatar ?? null));
    faceMap.colorSpace = T.SRGBColorSpace;
    const face = new T.Mesh(plane,new T.MeshBasicMaterial({map:faceMap,alphaTest:.45}));
    const canvas = document.createElement("canvas");
    canvas.width = 256; canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    const tag = new T.CanvasTexture(canvas);
    tag.colorSpace = T.SRGBColorSpace;
    const label = new T.Sprite(new T.SpriteMaterial({map:tag,depthWrite:false}));
    scene.add(face,label);
    const style = decodeStyle(look?.avatarBase);
    return {
      x:p.x,y:p.y,angle:p.angle,step:0,style,look,face,label,
      update(player: Pilot, distance: number) {
        const scale = Math.max(1.32,distance*.22);
        label.scale.set(scale,scale/4,1);
        label.position.set(this.x,2.25+scale*.125,this.y);
        const key = player.name + ":" + player.hp + ":" + !!player.shieldMs;
        if (key === label.name) return;
        label.name = key;
        ctx.clearRect(0,0,256,64);
        ctx.fillStyle = "#08122de8";
        ctx.beginPath();ctx.roundRect(0,0,256,64,14);ctx.fill();
        ctx.fillStyle = "#ffffff";ctx.font="bold 34px sans-serif";ctx.textAlign="center";
        ctx.fillText(player.name,128,38,226);
        ctx.fillStyle = player.shieldMs ? "#45faff" : "#ff527c";
        ctx.fillRect(10,48,236*player.hp/100,9);
        tag.needsUpdate = true;
      },
      dispose() {
        scene.remove(face,label);
        faceMap.dispose();tag.dispose();face.material.dispose();label.material.dispose();
      },
    };
  }
  const actors = new Map<string,ReturnType<typeof create>>();
  const batches = Object.values(parts);
  return {
    draw(frame: BlasterFrame, looks: TagLooks, me: Pilot, camera: T.PerspectiveCamera, angle: number, blend: number) {
      for (const mesh of batches) mesh.count = 0;
      shadows.count=0;
      const live = new Set<string>();
      const limit = Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect);
      const u = Math.cos(angle), v = Math.sin(angle);
      sight.origin.copy(camera.position);
      let targeted = false;
      for (const p of frame.players) {
        if (p.id === me.id || !p.hp) continue;
        live.add(p.id);
        const look = looks[p.id];
        let a = actors.get(p.id);
        if (!a || a.look?.avatar !== look?.avatar || a.look?.avatarBase !== look?.avatarBase) {
          a?.dispose();
          actors.set(p.id,a=create(p,look));
        }
        const dx = p.x-a.x, dy = p.y-a.y, speed = Math.hypot(dx,dy);
        const follow = speed > 3 ? 1 : blend;
        a.x += dx*follow; a.y += dy*follow;
        a.angle += delta(p.angle-a.angle)*blend;
        a.step += speed*follow*4;
        const x = a.x-camera.position.x, z = a.y-camera.position.z;
        const distance = Math.hypot(x,z);
        const visible = distance > .36 && Math.abs(delta(Math.atan2(z,x)-angle)) < limit+1.3/distance;
        a.face.visible = a.label.visible = visible;
        if (!visible) continue;
        a.label.visible = !blocked(x,z,distance);
        const along = x*u + z*v, side = x*v - z*u;
        if (!targeted && along > 0 && Math.abs(side) <= .55) {
          targeted = !blocked(u,v,Math.max(0,along-Math.sqrt(.55**2-side**2)));
        }
        const step = Math.sin(a.step)*Math.min(1,speed*3);
        const color = styleColor(a.style);
        const height = 1.03 + step*step*.045;
        model.position.set(a.x,height,a.y);
        model.rotation.y = Math.PI/2-a.angle;
        model.scale.setScalar(.61);
        model.updateMatrix();
        shadows.setMatrixAt(shadows.count++,pose.matrix.makeTranslation(a.x+.11,.012,a.y-.05));
        place("round",color,0,-.81,-.22,1.05,1.08,.87);
        for (const sign of [-1,1]) {
          place("round",color,.59*sign,-.83,.06+step*.18*sign,.43,.7,.47,sign*.34);
          place("round",color,.29*sign,-1.37,.04-step*.25*sign,.48,.57,.53);
        }
        animal(a.style.suit,step,place);
        wardrobe(a.style,color,step,place);
        place("box","#182238",-.55,-.7,.57,.33,.29,1.13);
        place("round","#e3efff",-.55,-.69,.59,.41,.35,.86);
        place("box","#55ffff",-.55,-.68,.69,.42,.05,.56);
        place("box","#ffba32",-.55,-.52,.51,.15,.09,.26);
        place("box",p.shieldMs ? "#59ffff" : "#ff6186",-.55,-.7,1.14,.29,.21,.06);
        a.face.position.set(0,-.06,.665).applyMatrix4(model.matrix);
        a.face.rotation.y = model.rotation.y;
        a.face.scale.setScalar(.61);
        a.update(p,distance);
      }
      for (const [id,actor] of actors) if (!live.has(id)) {actor.dispose();actors.delete(id);}
      for (const mesh of batches) {
        mesh.visible = !!mesh.count;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) {
          mesh.instanceColor.clearUpdateRanges();
          mesh.instanceColor.addUpdateRange(0,mesh.count*3);
          mesh.instanceColor.needsUpdate = true;
        }
      }
      shadows.instanceMatrix.needsUpdate=true;
      return targeted;
    },
    dispose() { actors.forEach(a => a.dispose());plane.dispose(); },
  };
}

export function mountBlaster(canvas: HTMLCanvasElement, frame: BlasterFrame) {
  const context = canvas.getContext("webgl2",{alpha:false,antialias:true});
  if (!context) return;
  const renderer = new T.WebGLRenderer({canvas,context});
  renderer.autoClear = false;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(68,1,.04,190);
  const sky = buildArena(scene,frame);
  const gun = weapon();
  const maximum = Math.max(64,frame.players.length);
  const rivals = opponents(scene,maximum,frame.walls);
  const rays = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),maximum);
  rays.frustumCulled = false;
  const halo=new T.InstancedMesh(new T.BoxGeometry(3.7,3.7,1),new T.MeshBasicMaterial({
    transparent:true,opacity:.25,depthWrite:false,blending:T.AdditiveBlending
  }),maximum);
  halo.frustumCulled=false;
  const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({
    transparent:true,opacity:.88,depthWrite:false,blending:T.AdditiveBlending
  }),maximum*6);
  sparks.frustumCulled=false;
  scene.add(rays,halo,sparks);
  const white=new T.Color(0xffffff);
  const ray = new T.Object3D(), point = new T.Vector3(), tint = new T.Color();
  let last = 0, lastShot = 0, recoil = 0, dead = true, quality = 2.5, samples = 0, elapsed = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function draw(now: number, frame: BlasterFrame, looks: TagLooks, p: Pilot, angle: number, moving: boolean) {
    const w = canvas.clientWidth,h = canvas.clientHeight;
    if (!w || !h) return;
    const dt = Math.min(100,now-last);
    last = now;
    elapsed += dt;samples++;
    if (elapsed > 2000) {
      if (elapsed/samples > 31) quality = Math.max(.8,quality-.25);
      else if (elapsed/samples < 19) quality = Math.min(2.5,quality+.15);
      elapsed = samples = 0;
    }
    const ratio = Math.min(Math.max(1.25,devicePixelRatio),quality,Math.sqrt(3200000/(w*h)));
    const width = Math.round(w*ratio),height = Math.round(h*ratio);
    if (canvas.width !== width || canvas.height !== height) renderer.setSize(width,height,false);
    if (camera.aspect !== w/h) {
      camera.aspect = gun.camera.aspect = w/h;
      camera.fov = T.MathUtils.clamp(90-14*w/h,55,88);
      camera.updateProjectionMatrix();gun.camera.updateProjectionMatrix();
    }
    const blend = 1-Math.exp(-dt/58);
    const snap = dead || Math.hypot(p.x-camera.position.x,p.y-camera.position.z)>3;
    camera.position.lerp(point.set(p.x,1.02,p.y),snap ? 1 : blend);
    camera.rotation.y = -Math.PI/2-angle;
    sky.position.set(camera.position.x,43,camera.position.z);
    if (!dead && p.shot>lastShot) recoil = 1;
    dead = !p.hp;
    lastShot = p.shot;
    const targeted = rivals.draw(frame,looks,p,camera,angle,blend);
    if (canvas.dataset.target !== String(targeted)) canvas.dataset.target = String(targeted);
    sparks.count=rays.count=0;
    for (const b of frame.beams) {
      if (rays.count >= maximum) break;
      const mine = Math.hypot(b.x-p.x,b.y-p.y)<1;
      const ox = b.x-(mine ? .19*Math.sin(angle) : 0);
      const oz = b.y+(mine ? .19*Math.cos(angle) : 0);
      const startY = mine ? .83 : .92;
      point.set(b.tx,1.02,b.ty);
      ray.position.set(ox,startY,oz);
      ray.scale.set(.025,.025,ray.position.distanceTo(point));
      ray.lookAt(point);
      ray.position.lerp(point,.5);
      ray.updateMatrix();
      rays.setMatrixAt(rays.count,ray.matrix);
      tint.setHex(mine ? 0x48efff : 0xff3855);
      halo.setMatrixAt(rays.count,ray.matrix);halo.setColorAt(rays.count,tint);
      rays.setColorAt(rays.count++,tint.lerp(white,.45));
      if(!reduced.matches){
        for(let j=0;j<6;j++){
          const a=j*2.4+now*.006;
          const length=.11+.07*Math.sin(now*.034+j);
          ray.position.set(b.tx+Math.cos(a)*length,1.02+Math.sin(a)*length,b.ty+Math.sin(a*3)*length);
          ray.rotation.set(a,j,a*.5);ray.scale.set(.029,.029,length*.78);ray.updateMatrix();
          sparks.setMatrixAt(sparks.count,ray.matrix);sparks.setColorAt(sparks.count++,tint);
        }
      }
    }
    halo.count=rays.count;
    for(const batch of [rays,halo,sparks])if(batch.count){
      batch.instanceMatrix.needsUpdate=true;
      if(batch.instanceColor)batch.instanceColor.needsUpdate=true;
    }
    renderer.clear();
    renderer.render(scene,camera);
    if (!dead) {
      const bob = !reduced.matches && moving ? .009*Math.sin(now*.013) : 0;
      const kick = reduced.matches ? 0 : recoil;
      const offset = Math.min(.245,.205*w/h);
      gun.gun.position.set(offset+bob,-.226+Math.abs(bob),-.76+.063*kick);
      gun.gun.rotation.set(.134+.11*kick,offset*.72,-.07);
      gun.flash.visible = recoil > .45;
      gun.flash.scale.setScalar(recoil);
      recoil *= Math.exp(-dt/75);
      renderer.clearDepth();
      renderer.render(gun.scene,gun.camera);
    }
  }
  function dispose() {
    rivals.dispose();
    const resources = new Set<{dispose():void}>();
    for (const root of [scene,gun.scene]) root.traverse(node => {
      if (node instanceof T.InstancedMesh) resources.add(node);
      if (node instanceof T.Mesh) {
        resources.add(node.geometry);
        resources.add(node.material);
        if (node.material.map) resources.add(node.material.map);
      }
    });
    resources.forEach(resource=>resource.dispose());
    renderer.dispose();
  }
  return {draw,dispose};
}
