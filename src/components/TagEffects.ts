import type { TagFrame, TagItem } from "@/game/tag";
import { WIDTH, HEIGHT, DEPTH, ORIGIN, sizeFor, type Runner } from "./TagScene";

type Brush = CanvasRenderingContext2D;
type Camera = {unit:number;x:number;y:number;scale:number;now:number;playing:boolean};

const styles = {
  shield: ["#61faff","#2267d8","M0 -11 10 -7 Q10 6 0 11 Q-10 6 -10 -7Z"],
  speed: ["#ffe460","#fc660b","M-10 -9 -2 0 -10 9 H-3 L5 0 -3 -9Z M0 -9 8 0 0 9 H6 L14 0 6 -9Z"],
  wall: ["#ff9e6b","#cc344c","M-12 -9 H-2 V-1 H-12Z M0 -9 H12 V-1 H0Z M-12 1 H-7 V9 H-12Z M-5 1 H5 V9 H-5Z M7 1 H12 V9 H7Z"],
  trap: ["#ea91ff","#922be3","M-11 -8 L-5 3 H5 L11 -8 V9 H-11Z M-3 -10 H3 L1 0 H-1Z"],
} satisfies Record<TagItem,string[]>;
const sprites = new Map<TagItem,HTMLCanvasElement>();

function medal(kind:TagItem) {
  const saved=sprites.get(kind);
  if(saved)return saved;
  const tile=document.createElement("canvas");
  tile.width=tile.height=112;
  const g=tile.getContext("2d")!;
  const [high,low,icon]=styles[kind];
  g.setTransform(2.5,0,0,2.5,56,56);
  const fill=g.createLinearGradient(0,-18,0,17);
  fill.addColorStop(0,high);
  fill.addColorStop(1,low);
  g.beginPath();
  g.arc(0,0,17,0,Math.PI*2);
  g.fillStyle=fill;
  g.shadowColor="#101439";
  g.shadowOffsetY=5;
  g.shadowBlur=5;
  g.fill();
  g.strokeStyle="#fff";
  g.lineWidth=1.5;
  g.stroke();
  g.fillStyle="#fff";
  g.fill(new Path2D(icon));
  sprites.set(kind,tile);
  return tile;
}

export function drawFieldItems(ctx:Brush,frame:TagFrame,c:Camera) {
  const {unit,scale,now,playing}=c;
  const px=(v:number)=>(WIDTH/2+v*scale-c.x)*unit;
  const py=(v:number)=>(HEIGHT/2+ORIGIN+(v*scale-c.y)*DEPTH)*unit;
  ctx.save();
  ctx.textAlign="center";
  ctx.textBaseline="middle";
  for(const item of frame.items){
    const x=px(item.x), y=py(item.y);
    if(x < -2*unit || y < -unit || x>(WIDTH+2)*unit || y>(HEIGHT+2)*unit) continue;
    const radius=unit*(playing ? 1.04 : .26);
    if(playing){
      ctx.fillStyle="#08173a55";
      ctx.beginPath();
      ctx.ellipse(x,y,.68*radius,.23*radius,0,0,Math.PI*2);
      ctx.fill();
    }
    const lift=playing ? .84+.14*Math.sin(now/260+item.x) : 0;
    ctx.drawImage(medal(item.kind),x-radius,y-radius*(1+lift),radius*2,radius*2);
  }
  for(const t of frame.traps){
    const x=px(t.x),y=py(t.y);
    const r=unit*(playing ? 1 : .29);
    ctx.globalAlpha=Math.min(1,t.ms/600);
    ctx.fillStyle="#511073db";
    ctx.strokeStyle="#ff95ef";
    ctx.lineWidth=r*.13;
    ctx.beginPath();
    ctx.ellipse(x,y,r,r*.66,0,0,Math.PI*2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle="#fcbcfe";
    ctx.font="900 "+r+"px system-ui";
    ctx.textAlign="center";
    ctx.fillText("!",x,y);
  }
  for(const wall of frame.walls){
    const u=unit*scale;
    const width=(wall.vertical ? .8 : 5)*u, height=(wall.vertical ? 5 : .8)*u*DEPTH;
    const x=px(wall.x)-width/2,y=py(wall.y)-height/2;
    ctx.globalAlpha=Math.min(1,wall.ms/600);
    ctx.fillStyle="#612544";
    ctx.fillRect(x,y-u*.54,width,height+u*.8);
    ctx.fillStyle="#ef5945";
    ctx.fillRect(x,y-u*.99,width,height+u*.92);
    ctx.fillStyle="#ffbb70";
    ctx.fillRect(x,y-u*.99,width,height);
    ctx.strokeStyle="#75263b";
    ctx.lineWidth=.08*u;
    ctx.strokeRect(x,y-u*.99,width,height+u*.92);
    for(let i=1;i<5;i++){
      ctx.fillStyle="#912d46";
      if(wall.vertical)ctx.fillRect(x,y-u*.99+height*i/5,width,.06*u);
      else ctx.fillRect(x+width*i/5,y-u*.99,.06*u,height+.92*u);
    }
  }
  ctx.restore();
}

export function drawPlayerEffects(ctx:Brush,runners:Runner[],unit:number,now:number,personal:boolean){
  const size=sizeFor(runners.length,personal)*unit;
  for(const {player:p,x,y} of runners){
    if(!p.freezeMs && !p.slowMs && !p.shieldMs && !p.speedMs)continue;
    ctx.save();
    ctx.translate((WIDTH/2+x)*unit,(HEIGHT/2+ORIGIN+y*DEPTH)*unit);
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.scale(size,size);
    if(p.shieldMs || p.slowMs || p.speedMs){
      ctx.beginPath();
      ctx.ellipse(0,-1,1.38,1.7,0,0,Math.PI*2);
      ctx.strokeStyle=p.shieldMs?"#62ffff":p.slowMs?"#ff84f7":"#ffdf57";
      ctx.fillStyle=p.shieldMs?"#41eeff38":p.slowMs?"#cb44fe40":"#ffde451a";
      ctx.lineWidth=.1;
      ctx.fill();ctx.stroke();
    }
    if(p.freezeMs){
      const phase=now ? Math.sin(now/70) : 0;
      ctx.lineJoin="round";
      ctx.shadowColor="#76deff";
      ctx.shadowBlur=10;
      ctx.strokeStyle="#fffbe5";
      ctx.fillStyle="#ffcf21";
      ctx.lineWidth=.08;
      ctx.beginPath();
      ctx.moveTo(.65+phase*.2,-5.6);
      ctx.lineTo(-.9,-3.5);
      ctx.lineTo(-.08,-3.5);
      ctx.lineTo(-.36,-2.27);
      ctx.lineTo(1,-3.97);
      ctx.lineTo(.24,-3.97);
      ctx.closePath();
      ctx.fill();ctx.stroke();
      for(const sign of [-1,1]){
        ctx.beginPath();
        ctx.moveTo(.94*sign,-2.4);
        ctx.lineTo((1.47+.24*phase)*sign,-1.4);
        ctx.lineTo(1.04*sign,-1.53);
        ctx.lineTo((1.51-.22*phase)*sign,-.45);
        ctx.stroke();
      }
      ctx.shadowBlur=0;
      ctx.fillStyle="#171039";
      ctx.beginPath();
      ctx.roundRect(-1,.12,2,.77,.32);
      ctx.fill();
      ctx.font="900 .54px system-ui";
      ctx.fillStyle="#ffeb60";ctx.textAlign="center";
      ctx.fillText((Math.ceil(p.freezeMs/100)/10).toFixed(1)+"s",0,.5);
    }
    ctx.restore();
  }
}
