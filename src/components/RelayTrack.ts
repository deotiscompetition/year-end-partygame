import { decodeStyle } from "@/game/avatar";
import type { RelayFrame } from "@/game/relay";
import { createScene, DEPTH, ORIGIN, faceCanvas, fallbackRunner, type Look, type TrackRunner } from "./TagScene";

type View = { frame: RelayFrame; looks: Record<string,Look>; playerId?: string };
type Athlete = TrackRunner & { meters: number; lane: number };
const clamp = (n:number, min:number, max:number) => Math.max(min, Math.min(max,n));

export function mountTrack(track: HTMLCanvasElement, layer: HTMLCanvasElement, read:()=>View) {
  const ctx = track.getContext("2d")!;
  let scene: ReturnType<typeof createScene> = null;
  try { scene = createScene(layer,document.createElement("canvas")); } catch { /* 2D 대체 */ }
  function fallback(){ scene?.dispose(); scene=null; layer.hidden=true; }
  layer.hidden=false;
  layer.addEventListener("webglcontextlost",fallback);
  const athletes = new Map<string,Athlete>();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let w=0,h=0,raf=0,last=performance.now(),serial=0;
  function resize(){
    w=track.clientWidth; h=track.clientHeight;
    const d=Math.min(devicePixelRatio,2);
    track.width=Math.round(w*d);track.height=Math.round(h*d);
    ctx.setTransform(d,0,0,d,0,0);
    if(w && h)scene?.resize(track.width,track.height);
  }
  const observer = new ResizeObserver(resize);
  observer.observe(track);
  resize();
  const runners: Athlete[]=[];
  let prev: RelayFrame | undefined, costumes:View["looks"]|undefined;
  type Racer = RelayFrame["players"][number];
  let order:Racer[]=[];
  function tick(now:number){
    raf=requestAnimationFrame(tick);
    const dt=clamp(now-last,1,80);last=now;
    if(!w||!h)return;
    const {frame,playerId,looks}=read();
    const mine=frame.players.find(p=>p.id===playerId);
    if(prev!==frame || costumes!==looks){
      prev=frame; costumes=looks;
      for(const p of frame.players){
        const look=looks[p.id], old=athletes.get(p.id);
        if(old && old.base===look?.avatarBase && old.avatar===(look?.avatar??null))continue;
        const avatar=look?.avatar??null;
        athletes.set(p.id,{player:{id:p.id},lane:old?.lane??serial++,meters:old?.meters??p.distance,
          x:0,y:0,yaw:0,lean:0,stride:0,step:0,gait:0,prints:[],style:decodeStyle(look?.avatarBase),
          base:look?.avatarBase,avatar,face:faceCanvas(avatar)});
      }
      order=[...frame.players].sort((a,b)=>athletes.get(a.id)!.lane-athletes.get(b.id)!.lane);
      if(mine){
        const i=order.indexOf(mine);
        const adjacent=order.filter(p=>p!==mine);
        order=adjacent.length ? [adjacent[(i+adjacent.length-1)%adjacent.length],mine,...(adjacent.length>1?[adjacent[i%adjacent.length]]:[])] : [mine];
      }
    }
    const count=Math.max(1,order.length), gap=Math.min(w*.06,40);
    const lane=Math.min((w-2*gap)/count,h*(mine ? .46 : .31),w*.49);
    const left=(w-lane*count)/2;
    const unit=Math.min(lane*.35,h*.11);
    const size=unit>0?unit:1;
    // 지면을 화면 좌표로 환산한다. 한 명이 화면 높이의 1/3을 넘지 않는다.
    const scale=h/20;
    const camera={width:w/scale,height:h/scale,size:size/scale};
    const leader=frame.players[0];
    const max=Math.max(20,leader?.distance??0);
    const top=Math.min(h*.49,Math.max(size*3.2+30,h*.23)), bottom=h-(h>280?55:30);
    const rail=h>280?43:24;
    const trackLight=ctx.createLinearGradient(0,0,0,h);
    trackLight.addColorStop(0,"#240b3d88");trackLight.addColorStop(.24,"#ffc88f16");
    trackLight.addColorStop(.72,"#ffb06422");trackLight.addColorStop(1,"#31032477");
    const gradient=ctx.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,"#104d63");gradient.addColorStop(1,"#18966e");
    ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
    ctx.textAlign="center";ctx.textBaseline="middle";
    const offset=reduced.matches?0:((athletes.get((mine??leader)?.id)?.meters??0)*12)%40;
    for(let y=-offset;y<h;y+=40){
      ctx.fillStyle="#ffffff14";ctx.fillRect(0,y,w,20);
      for(const x of [left-6,w-left+2]){
        ctx.fillStyle="#fff4bd";ctx.fillRect(x,y,4,21);
        ctx.fillStyle="#ff535b";ctx.fillRect(x,y+21,4,19);
      }
    }
    runners.length=0;
    for(const [i,p] of order.entries()){
      const a=athletes.get(p.id)!;
      const self=p===mine, boost=p.boostMs>0;
      const x=left+(i+.5)*lane;
      const start=x-lane/2;
      const before=a.meters;
      a.meters+=(p.distance-before)*(1-Math.exp(-dt/68));
      const y=mine ? clamp(h*.65+(a.meters-mine.distance)*h*.023,top,bottom) : top+(bottom-top)*a.meters/max;
      ctx.fillStyle=self?"#087eb3":i%2?"#b94043":"#cf4b48";
      ctx.fillRect(start,0,lane+.5,h);
      ctx.fillStyle=trackLight;ctx.fillRect(start,0,lane+.5,h);
      const leaderLane=leader===p && p.distance>0;
      ctx.fillStyle=leaderLane?"#6a3619":"#121939ba";
      ctx.fillRect(start,0,lane,26);
      ctx.fillRect(start,h-rail,lane,rail);
      ctx.fillStyle="#ffefceaa";ctx.fillRect(start,0,Math.min(2,lane*.07),h);
      ctx.save();
      ctx.beginPath();ctx.rect(start+1,26,lane-1,h-rail-26);ctx.clip();
      const pitch=Math.max(36,h/8);
      const traveled=reduced.matches?0:a.meters;
      const origin=y-traveled*pitch/5;
      for(let mark=Math.max(0,Math.floor(-origin/pitch));origin+mark*pitch<h;mark++){
        const z=origin+mark*pitch;
        if(mark%10===0){
          const cell=Math.min(lane/8,9);
          for(let k=0;k<lane/cell;k++){
            ctx.fillStyle=k%2?"#fefff0aa":"#241b3999";ctx.fillRect(start+k*cell,z,cell+.5,cell);
            ctx.fillStyle=k%2?"#241b3999":"#fefff0aa";ctx.fillRect(start+k*cell,z+cell,cell+.5,cell);
          }
        }else if(mark%2===0){
          ctx.fillStyle="#fff4da55";ctx.fillRect(start,z,lane,2);
        }else{
          ctx.fillStyle="#fff4da44";ctx.fillRect(start+lane*.08,z,lane*.13,3);
          ctx.fillRect(start+lane*.80,z,lane*.13,3);
        }
        if(lane>68 && mark%2===0){
          ctx.fillStyle="#fff3dd99";ctx.font="italic 900 "+Math.min(24,lane*.2)+"px system-ui";
          ctx.fillText(mark===0?"START":(mark*5)+"m",x,z-15,lane*.8);
        }
      }
      if(boost){
        const flare=ctx.createLinearGradient(0,y-size*5,0,y);
        flare.addColorStop(0,"#ffb32600");flare.addColorStop(1,"#ffce36");
        ctx.fillStyle=flare;ctx.fillRect(start+2,y-size*5,lane-3,size*5);
        ctx.fillStyle="#fff294";
        for(let k=0;k<6;k++){
          const t=((reduced.matches?0:now/490)+k*.17)%1;
          ctx.fillRect(x+Math.sin(k*7)*lane*.4,y-size*(1+4*t),2,size*.5);
        }
      }
      if(!reduced.matches && p.speed>1){
        for(let k=0;k<4;k++){
          const t=(a.stride/Math.PI+k*.5)%2/2;
          ctx.fillStyle=boost?"#fff56c":"#ffedd4";
          ctx.globalAlpha=(1-t)*.75;
          ctx.beginPath();ctx.arc(x+(k%2?1:-1)*size*(.33+t*.94),y-size*(t*.72+.12),size*(.06+t*.105),0,Math.PI*2);ctx.fill();
        }
        ctx.globalAlpha=1;
      }
      ctx.restore();
      const first=p.distance===leader.distance && p.distance>0;
      ctx.fillStyle=self?"#fff286":first?"#ffdc5f":"#fff3de";
      ctx.font="900 "+clamp(lane*.36,10,20)+"px system-ui";
      ctx.fillText(self?"나":String(a.lane+1),x,14,lane*.9);
      ctx.font="bold "+clamp(lane*.29,9,15)+"px system-ui";
      ctx.fillText(p.name,x,h-13,lane*.93);
      if(h>280)ctx.fillText(p.distance.toFixed(1)+"m",x,h-31,lane*.92);
      if(boost||self||(!mine&&first)){
        ctx.fillStyle="#ffeb70";ctx.beginPath();ctx.ellipse(x,y,size*1.19,size*.48,0,0,Math.PI*2);ctx.fill();
      }
      a.x=(x-w/2)/scale;a.y=((y-h/2)/scale-ORIGIN)/DEPTH;
      const pace=Math.min(1,p.speed/3);
      a.gait= (a.gait??0)+(pace-(a.gait??0))*(1-Math.exp(-dt/70));
      a.stride+=Math.min(.024*dt,Math.max(0,a.meters-before)*2.25);
      a.step=Math.sin(a.stride)*a.gait;
      a.yaw=.18*Math.cos(a.stride)*a.gait;
      a.lean=.067*a.step;
      runners.push(a);
      if(!scene){
        ctx.save();ctx.translate(x,y);ctx.scale(size,size);fallbackRunner(ctx,a);ctx.restore();
      }
    }
    scene?.draw(runners,1,0,0,camera);
  }
  raf=requestAnimationFrame(tick);
  return ()=>{cancelAnimationFrame(raf);observer.disconnect();layer.removeEventListener("webglcontextlost",fallback);scene?.dispose();};
}
