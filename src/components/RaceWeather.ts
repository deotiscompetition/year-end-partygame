import type { RaceWeather } from "@/game/drive";

export const skyLabel={sun:"맑음",rain:"비",snow:"눈"};
export function precipitation(weather:RaceWeather){
  if(weather==="sun")return;
  const snow=weather==="snow";
  // Preallocate layers once and draw one path per depth, independent of frame rate.
  const layers=[.45,.75,1].map(scale=>({scale,drops:Array.from({length:snow?56:82},()=>({
    x:Math.random(),y:Math.random(),rate:.72+Math.random()*.48
  }))}));
  return (ctx:CanvasRenderingContext2D,w:number,h:number,time:number,speed:number)=>{
    ctx.save();
    ctx.fillStyle=snow?"#d4ecff17":"#10234235";
    ctx.fillRect(0,0,w,h);
    for(const {scale,drops} of layers){
      const t=time*.001*scale;
      ctx.globalAlpha=.22+scale*.58;
      ctx.fillStyle="#fff";ctx.strokeStyle="#c8edff97";ctx.lineWidth=.3+scale;
      ctx.beginPath();
      const count=Math.min(drops.length,Math.ceil(w*h/5300)+20);
      for(let i=0;i<count;i++){
        const p=drops[i],dy=t*p.rate*(snow?.25:1.45);
        const y=((p.y+dy)%1)*(h+50)-25;
        const x=((p.x-dy*.12+(snow?.029*Math.sin(t*2+p.y*40):0))%1+1)%1*w;
        if(snow){
          const r=scale*p.rate*2.65;
          ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,Math.PI*2);
        }else{
          const len=(14+speed*.48)*scale;
          ctx.moveTo(x,y);ctx.lineTo(x-len*.23,y+len);
        }
      }
      if(snow)ctx.fill();else ctx.stroke();
    }
    ctx.restore();
  };
}
