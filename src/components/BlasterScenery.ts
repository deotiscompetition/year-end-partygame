import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { BlasterFrame } from "@/game/blaster";

function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function deck(g: CanvasRenderingContext2D) {
  g.fillStyle = "#131937";
  g.fillRect(0, 0, 512, 512);
  const panel = g.createLinearGradient(0,0,512,512);
  panel.addColorStop(0, "#697da2");
  panel.addColorStop(1, "#384562");
  g.fillStyle = panel;
  g.beginPath(); g.roundRect(3,3,506,506,24); g.fill();
  g.strokeStyle = "#6a789c";
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = "#ffffff0e";
  for (let i = 0; i < 8000; i++) g.fillRect(Math.random()*512, Math.random()*512, 2, 2);
  for (let side = 0; side < 4; side++) {
    g.fillStyle = "#151d3a";
    g.fillRect(193,0,126,12);
    g.fillRect(25,25,8,8);
    g.fillStyle = "#72efff";
    g.fillRect(215,4,82,4);
    g.fillStyle = "#91a4bd";
    for (let i = 0; i < 9; i++) g.fillRect(75+i*7,18,3,11);
    g.translate(512,0); g.rotate(Math.PI / 2);
  }
  g.fillStyle = "#90a9cc";
  g.fillRect(243,254,26,4); g.fillRect(254,243,4,26);
}

// Bake soft contact shadows and pools of light once at map creation.
function deckLighting(g:CanvasRenderingContext2D,{size,walls}:BlasterFrame){
  const k=1024/size;
  g.fillStyle="#ffffff";g.fillRect(0,0,1024,1024);
  g.save();
  g.translate(512,512);
  for(const r of [k*4,k*4.25]){
    g.lineWidth=r===k*4?5:1;
    g.strokeStyle="#f2bc51";g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.stroke();
  }
  g.restore();
  g.shadowBlur=k*.5;g.shadowColor="#152039d9";
  g.strokeStyle="#182a50";g.lineWidth=6;g.strokeRect(0,0,1024,1024);
  for(const {x,y,w,h} of walls){
    g.fillStyle="#17284b50";g.shadowOffsetX=k*.95;g.shadowOffsetY=-k*.48;
    g.fillRect(x*k,y*k,w*k,h*k);
    g.shadowOffsetX=g.shadowOffsetY=0;
    g.fillStyle="#0c142f";g.fillRect(x*k,y*k,w*k,h*k);
  }
  g.shadowBlur=0;
  g.globalCompositeOperation="multiply";
  walls.forEach(({x,y,w,h},i)=>{
    const hue=i%2?"#ff7eaa":"#5cf6ff";
    for(const sign of [-1,1]){
      const cx=(x+w/2)*k,cz=(y+h/2)*k;
      g.save();g.translate(cx,cz+sign*h*k/2);g.scale(w*.65,.9);
      const grad=g.createRadialGradient(0,0,0,0,0,k);
      grad.addColorStop(0,hue);grad.addColorStop(1,hue+"00");
      g.fillStyle=grad;g.fillRect(-k,-k,2*k,2*k);g.restore();
    }
  });
}

function armor(g:CanvasRenderingContext2D){
  const panel=g.createLinearGradient(0,0,120,512);
  ["#9ab7d1","#7185ac","#485984","#303c61","#141b35"].forEach((c,i)=>panel.addColorStop(i/4,c));
  g.fillStyle=panel;g.fillRect(0,0,512,512);
  for(let i=0;i<12500;i++){
    g.fillStyle=i%2?"#00000009":"#ffffff0a";g.fillRect(Math.random()*512,Math.random()*512,2,2);
  }
  const plate=new Path2D("M29 85L78 36H434L483 85V360L433 410H79L29 360Z");
  g.lineWidth=8;g.strokeStyle="#c4e7ff99";g.stroke(plate);
  g.translate(0,-3);g.lineWidth=5;g.strokeStyle="#212e4a";g.stroke(plate);g.translate(0,3);
  for(const x of [56,456])for(const y of [102,340]){
    g.fillStyle="#18223f";g.beginPath();g.arc(x,y,9,0,2*Math.PI);g.fill();
    g.fillStyle="#aecadf";g.fillRect(x-4,y-2,8,4);
  }
  for(let i=0;i<6;i++){
    g.fillStyle="#0e1a35";g.fillRect(128+i*45,338,32,28);
    g.fillStyle="#8197b7";g.fillRect(128+i*45,366,32,3);
  }
  g.fillStyle="#152441";g.fillRect(0,433,512,44);
  for(let i=0;i<18;i++){
    g.fillStyle=i%6<3?"#f5b742":"#344367";
    g.beginPath();g.moveTo(i*30,439);g.lineTo(i*30+21,439);g.lineTo(i*30+8,470);g.lineTo(i*30-13,470);g.fill();
  }
  g.fillStyle="#ddf6ff";g.fill(new Path2D("M256 96L344 218H303L256 155L209 218H168Z M256 180L297 236H215Z"));
  g.textAlign="center";g.font="bold 29px Arial";g.fillText("P U L S E",256,286);
}

export function buildArena(scene:T.Scene,frame:BlasterFrame){
  const {walls,size}=frame;
  const skyMap=new T.TextureLoader().load("/pulse-sky.webp");
  skyMap.colorSpace=T.SRGBColorSpace;
  skyMap.wrapS=T.MirroredRepeatWrapping;
  skyMap.repeat.x=2;
  const sky=new T.Mesh(new T.CylinderGeometry(105,105,175,96,1,true),
    new T.MeshBasicMaterial({map:skyMap,side:T.BackSide,fog:false}));
  sky.rotation.y=.74;scene.add(sky);
  scene.fog=new T.FogExp2(0xefd7e7,.015);
  const ground=paint(512,512,deck);
  ground.wrapS=ground.wrapT=T.RepeatWrapping;
  ground.repeat.setScalar(size/4);ground.anisotropy=8;
  const lightMap=paint(1024,1024,g=>deckLighting(g,frame));
  lightMap.colorSpace=T.NoColorSpace;
  const surface=new T.MeshPhongMaterial({map:ground,specular:0x636586,shininess:24});
  surface.onBeforeCompile=shader=>{
    shader.uniforms.illumination={value:lightMap};
    shader.vertexShader="varying vec2 deckUv;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ndeckUv=uv;");
    shader.fragmentShader="varying vec2 deckUv;uniform sampler2D illumination;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
      vec3 shade = texture2D(illumination,deckUv).rgb;
      outgoingLight *= .19+.81*shade;
      float glow=max(shade.r,shade.g)-min(shade.r,shade.g);
      outgoingLight += glow*shade*.58;
      #include <opaque_fragment>
    `);
  };
  surface.addEventListener("dispose",()=>lightMap.dispose());
  const floor=new T.Mesh(new T.PlaneGeometry(size,size),surface);
  floor.rotation.x=-Math.PI/2;floor.position.set(size/2,0,size/2);scene.add(floor);
  scene.add(new T.HemisphereLight(0xfffaff,0xb5b9ff,1.68));
  const sun=new T.DirectionalLight(0xffd3ac,2.35);
  sun.position.set(-6,8,3);scene.add(sun);
  const rim=new T.DirectionalLight(0x78dfff,1.45);
  rim.position.set(5,3,-4);scene.add(rim);
  const pos=new T.Object3D(),tint=new T.Color();
  // Keep static instances in spatial batches so off-camera sectors can be culled.
  const batches:(()=>void)[]=[];
  function batch(material:T.Material,segments=0){
    const geometry=segments?new RoundedBoxGeometry(1,1,1,segments,.065):new T.BoxGeometry();
    const sectors=new Map<number,{matrix:T.Matrix4;color:number}[]>();
    const divisions=Math.ceil(size/36);
    const index=(value:number)=>Math.min(divisions-1,Math.max(0,Math.floor(value*divisions/size)));
    batches.push(()=>{
      for(const entries of sectors.values()){
        const mesh=new T.InstancedMesh(geometry,material,entries.length);
        entries.forEach(({matrix,color},i)=>{
          mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.setHex(color));
        });
        mesh.computeBoundingSphere();
        scene.add(mesh);
      }
    });
    return (x:number,y:number,z:number,w:number,h:number,d:number,color:number)=>{
      pos.position.set(x,y,z);pos.scale.set(w,h,d);pos.updateMatrix();
      const id=index(x)+index(z)*divisions;
      if(!sectors.has(id))sectors.set(id,[]);
      sectors.get(id)!.push({matrix:pos.matrix.clone(),color});
    };
  }
  const panelMap=paint(512,512,armor);panelMap.anisotropy=4;
  const plate=batch(new T.MeshPhongMaterial({map:panelMap,shininess:36,specular:0x656988}),2);
  const steel=batch(new T.MeshPhongMaterial({shininess:48,specular:0x6c828f}),1);
  const glow=batch(new T.MeshBasicMaterial());
  const dark=0x192745;
  walls.forEach(({x,y,w,h},i)=>{
    const cx=x+w/2,z=y+h/2;
    const hue=i%2?0xff507f:0x47faff;
    for(const side of [-1,1]){
      plate(cx+(w>h?side*w/4:0),1.22,z+(w<h?side*h/4:0),w>h?w/2:w,2.39,w<h?h/2:h,i%2?0xffdae6:0xb2f4ff);
    }
    steel(cx,2.41,z,w+.06,.17,h+.06,dark);
    steel(cx,.09,z,w+.1,.18,h+.1,dark);
    for(const altitude of [.19,2.29])glow(cx,altitude,z,w+.035,.055,h+.035,hue);
    for(const dx of [0,w])for(const dz of [0,h]){
      steel(x+dx,1.2,y+dz,.132,2.48,.132,dark);
      steel(x+dx,.44,y+dz,.21,.66,.21,0x384764);
      glow(x+dx,1.86,y+dz,.144,.6,.144,hue);
    }
  });
  for(let side=0;side<4;side++){
    const along=side%2===0,k=side<2?-.18:size+.18;
    function rail(at:number,y:number,width:number,height:number,depth:number,color:number,lit=false){
      (lit?glow:steel)(along?at:k,y,along?k:at,along?width:depth,height,along?depth:width,color);
    }
    const hue=side%2?0xff568d:0x5cfbff;
    rail(size/2,.53,size+.4,1.06,.35,0x34426a);
    rail(size/2,.96,size+.4,.065,.37,hue,true);
    rail(size/2,1.47,size+.4,.14,.28,dark);
    rail(size/2,1.54,size+.4,.035,.27,0xd6f5ff,true);
    const n=Math.ceil(size/3);
    for(let i=0;i<n;i++){
      const a=i*size/n;
      rail(a,.79,.24,1.61,.43,dark);
      rail(a,1.28,.26,.28,.44,hue,true);
      rail(a+size/n/2,.55,size/n-.34,.59,.39,0x596890);
      rail(a+size/n/2,.55,1.18,.044,.42,0xd1e6ff,true);
    }
  }
  for(const build of batches)build();
  return sky;
}
