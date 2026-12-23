import {trailCues,type Athlete} from "./trailCues";
import type {TrailCue} from "./trailAudio";

const tau=Math.PI*2;
const colors=["#ffdf50","#fff","#ff557a","#49fff6","#c493ff"];
const tint:Record<TrailCue,string>={
  jump:"#85ffae",land:"#fff3cd",slide:"#8fefff",hit:"#ff5139",shield:"#5bfbff",
  block:"#69eeff",boost:"#ffbe38",pickup:"#ffe651",finish:"#ffce43",zone:"#fff",ready:"#fff"
};

// 한 화면에 한 주자만 추적한다. 입자는 시간으로 위치를 계산하여 프레임별 객체 생성을 피한다.
export function trailEffects(g:CanvasRenderingContext2D){
  let previous:Athlete|undefined;
  const events=new Map<TrailCue,number>();
  function update(p:Athlete,now:number,reduced:boolean){
    if(previous?.id!==p.id||reduced)events.clear();
    if(!reduced&&previous!==p)for(const cue of trailCues(previous,p))events.set(cue,now);
    previous=p;
    return now-(events.get("finish")??-Infinity);
  }
  function ring(x:number,y:number,r:number,ratio:number,color:string,width:number){
    g.strokeStyle=color;g.lineWidth=width;g.beginPath();g.ellipse(x,y,r,r*ratio,0,0,tau);g.stroke();
  }
  function draw(p:Athlete,now:number,w:number,h:number,x:number,y:number,u:number,lift:number){
    g.save();
    const cy=y-u*(1.18+lift);
    if(p.boostMs>0||p.pose==="slide"){
      const hot=p.boostMs>0;
      const length=hot?2.8:1.55;
      for(let i=0;i<18;i++){
        const t=(now/380+i*.618)%1;
        const dx=(i%2?1:-1)*(.35+t*.84+.21*Math.sin(i*23))*u;
        const py=y+u*(t*length-.2);
        g.strokeStyle=i%3===0?"#fff":hot?"#ffbc28":"#85faff";
        g.globalAlpha=1-t;g.lineWidth=u*.1*(1-t)+1;
        g.beginPath();g.moveTo(x+dx,py);g.lineTo(x+dx*1.21,py+u*.48);g.stroke();
      }
      if(hot){
        for(let i=0;i<32;i++){
          const t=(now/560+i*.382)%1;
          const edge=(i%2?1:-1)*w*.65;
          const rise=(Math.sin(i*33)*.66+.15)*h;
          const f=.44+.56*t;
          g.globalAlpha=.65*Math.sin(t*Math.PI);g.lineWidth=1+t*3;
          g.strokeStyle=i%3?"#fff":"#ffde65";
          g.beginPath();g.moveTo(w/2+edge*f,h*.35+rise*f);
          g.lineTo(w/2+edge*(f+.18),h*.35+rise*(f+.18));g.stroke();
        }
      }
    }
    if(p.shieldMs>0){
      const radius=u*(1.66+.045*Math.sin(now/100));
      const gradient=g.createRadialGradient(x,cy,0,x,cy,radius);
      gradient.addColorStop(0,"#1db9ff12");gradient.addColorStop(.76,"#29e7ff33");gradient.addColorStop(1,"#a8ffffcc");
      g.globalAlpha=1;g.fillStyle=gradient;g.beginPath();g.arc(x,cy,radius,0,tau);g.fill();
      ring(x,cy,radius,1,"#d1ffff",2);
      for(let i=0;i<6;i++){
        const angle=now/510+i*tau/6;
        g.fillStyle="#fff";g.beginPath();g.arc(x+Math.cos(angle)*radius,cy+Math.sin(angle)*radius,3,0,tau);g.fill();
      }
    }
    for(const [cue,start] of events){
      const finish=cue==="finish",zone=cue==="zone",ground=cue==="land"||cue==="jump";
      const t=(now-start)/(finish?2400:zone?800:580);
      if(t>=1){events.delete(cue);continue;}
      const age=1-(1-t)**2;
      g.globalAlpha=1-t;
      if(cue==="hit"||zone){
        const edge=g.createLinearGradient(0,0,w,0);
        edge.addColorStop(0,tint[cue]);edge.addColorStop(.2,"transparent");edge.addColorStop(.8,"transparent");edge.addColorStop(1,tint[cue]);
        g.fillStyle=edge;g.fillRect(0,0,w,h);
      }
      if(!finish&&!zone)ring(x,ground?y:cy,u*(.6+age*1.85),ground?.29:1,tint[cue],1+5*(1-t));
      for(let i=0;i<(finish?84:16);i++){
        const a=i*2.4;
        const radius=u*(.68+age*(1.65+.96*Math.sin(i*17)));
        g.save();
        if(finish){
          const v=(t*1.6+i*.037)%1;
          g.translate(w*((i*.618)%1)+18*Math.sin(a+v*7),h*(v*1.2-.1));
          g.rotate(a+v*10);g.fillStyle=colors[i%colors.length];
          g.fillRect(-4,-6,8*Math.cos(a+v*11),12);
        }else{
          g.translate(x+Math.cos(a)*radius,ground?y+Math.sin(a)*radius*.22:cy+Math.sin(a)*radius+u*t*t);
          g.rotate(a+age*2);g.fillStyle=i%2?tint[cue]:"#fff";
          const r=u*(.08+.08*(1-t));
          g.fillRect(-r,-r*.24,2*r,r*.48);g.fillRect(-r*.24,-r,r*.48,2*r);
        }
        g.restore();
      }
    }
    g.restore();
  }
  return {draw,update};
}
