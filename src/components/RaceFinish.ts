import * as T from "three";

// Timed distance race: the gate represents the shared deadline, never a scoring obstacle.
export function makeFinish(scene:T.Scene,flight:boolean){
  const root=new T.Group();
  root.visible=false;
  scene.add(root);
  const width=flight?16:12,height=flight?16:6.3;
  const ink=document.createElement("canvas");
  ink.width=1024;ink.height=160;
  const ctx=ink.getContext("2d")!;
  const dark="#081630",bright="#fffdec";
  ctx.fillStyle=dark;ctx.fillRect(0,0,1024,160);
  for(let y=0;y<4;y++)for(let x=0;x<25;x++){
    ctx.fillStyle=(x+y)%2?bright:dark;
    ctx.fillRect(12+x*40,y*40,40,40);
  }
  const check=new T.CanvasTexture(ink);
  check.colorSpace=T.SRGBColorSpace;
  check.anisotropy=8;
  const banner=document.createElement("canvas");
  banner.width=1024;banner.height=160;
  const g=banner.getContext("2d")!;
  g.drawImage(ink,0,0);
  g.fillStyle=dark;g.fillRect(208,0,608,160);
  g.fillStyle="#ffd441";g.fillRect(0,0,1024,9);g.fillRect(0,151,1024,9);
  g.font="italic 1000 125px Arial";g.textAlign="center";g.fillText("FINISH",512,125);
  const label=new T.CanvasTexture(banner);
  label.colorSpace=T.SRGBColorSpace;
  const flag=new T.MeshBasicMaterial({map:label});
  const stripe=new T.MeshBasicMaterial({map:check});
  const gold=new T.MeshBasicMaterial({color:0xffb013});
  const post=new T.MeshStandardMaterial({color:0x15234e});
  const box=new T.BoxGeometry();
  const bottom=flight?-8:0;
  function beam(material:T.Material,x:number,y:number,z:number,w:number,h:number,depth:number){
    const mesh=new T.Mesh(box,material);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,depth);root.add(mesh);
    return mesh;
  }
  for(const side of [-1,1]){
    beam(post,side*width/2,bottom+height/2,0,.48,height,.52);
    beam(gold,side*width/2,bottom+height/2,.28,.18,height,.05);
  }
  beam(flag,0,bottom+height,0,width+.6,width*.16,.38);
  if(flight)beam(stripe,0,bottom,0,width,.92,.22);
  else beam(stripe,0,.055,0,11.1,1.74,.035).rotation.x=-Math.PI/2;
  return {root,dispose(){
    scene.remove(root);
    for(const asset of [box,label,check,flag,stripe,gold,post])asset.dispose();
  }};
}
