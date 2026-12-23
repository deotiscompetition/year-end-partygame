import {TRAIL_LENGTH, TRAIL_GAP, TRAIL_POSE_MS, trailObstacle, trailRow, type TrailFrame} from "@/game/trail";
import {decodeStyle} from "@/game/avatar";
import {trailEffects} from "./TrailEffects";
import {createScene, DEPTH, ORIGIN, faceCanvas, fallbackRunner, type TrackRunner, type Look} from "./TagScene";

type View={frame:TrailFrame;looks:Record<string,Look>;playerId?:string};
type Model=TrackRunner & {meters:number; lane:number};
const palettes=[
  ["#51b4fa","#fff5bc","#51bb7a","#278962","#78c65e","#fac76e","#f8bc5e"],
  ["#368aff","#fcf9cb","#2fcacf","#1372ad","#3adce1","#e3a873","#efc289"],
  ["#1e175e","#fe86a5","#372b76","#171949","#483287","#454382","#554d94"]
];
export const region=(d:number)=>Math.min(2,Math.floor(d/100));

export function mountTrail(canvas:HTMLCanvasElement, layer:HTMLCanvasElement, read:()=>View){
  const g=canvas.getContext("2d")!;
  const effects=trailEffects(g);
  let world:ReturnType<typeof createScene>=null;
  try{world=createScene(layer,document.createElement("canvas"));}catch{ /* Canvas 대체 */ }
  function lost(){world?.dispose();world=null;layer.hidden=true;}
  layer.hidden=false;
  layer.addEventListener("webglcontextlost",lost);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const models=new Map<string,Model>();
  let w=0,h=0,last=performance.now(),raf=0;
  function resize(){
    w=canvas.clientWidth;h=canvas.clientHeight;
    const d=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);g.setTransform(d,0,0,d,0,0);
    if(w&&h)world?.resize(canvas.width,canvas.height);
  }
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  function rect(color:string,x:number,y:number,width:number,height:number){
    g.fillStyle=color;g.fillRect(x,y,width,height);
  }
  function ball(color:string,x:number,y:number,r:number){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
  }
  function poly(color:string,...coords:number[]){
    g.fillStyle=color;g.beginPath();
    for(let i=0;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);
    g.closePath();g.fill();
  }
  function tick(now:number){
    raf=requestAnimationFrame(tick);
    const dt=Math.max(1,Math.min(80,now-last));last=now;
    const {frame,playerId,looks}=read();
    const me=frame.players.find(p=>p.id===playerId)??frame.players.find(p=>p.finishMs===null)??frame.players[0];
    if(!me||!w||!h)return;
    const victory=effects.update(me,now,reduced.matches);
    const blend=1-Math.exp(-dt/60);
    for(const p of frame.players){
      const look=looks[p.id],avatar=look?.avatar??null;
      let a=models.get(p.id);
      if(!a || a.avatar!==avatar || a.base!==look?.avatarBase){
        a={player:{id:p.id},x:0,y:0,lane:p.x,meters:p.distance,step:0,stride:0,lean:0,yaw:Math.PI,gait:0,prints:[],base:look?.avatarBase,style:decodeStyle(look?.avatarBase),avatar,face:faceCanvas(avatar)};
        models.set(p.id,a);
      }
      const travel=(p.distance-a.meters)*blend;
      a.meters+=travel;a.lane+=(p.x-a.lane)*blend;
      a.stride+=Math.min(.025*dt,travel*2.5);
      a.gait=((a.gait??0)*(1-blend)+blend*Math.min(1,p.speed*.42));
      const phase=p.poseMs/TRAIL_POSE_MS;
      const jump=p.pose==="jump"?4*phase*(1-phase):0;
      const slide=p.pose==="slide"?Math.min(1,phase*6,(1-phase)*6):0;
      a.jump=(a.jump??0)*(1-blend)+jump*blend;
      a.slide=(a.slide??0)*(1-blend)+slide*blend;
      a.step=Math.sin(a.stride)*a.gait*(1-a.slide);
      a.lean=(p.x-a.lane)*.42;
      a.yaw=(p.finishMs!==null?0:Math.PI)-a.lean;
      if(p===me&&!reduced.matches){
        if(victory<1500){
          const turn=Math.min(1,victory/550);
          a.yaw=Math.PI*(1-turn*turn*(3-2*turn));
          a.jump=Math.abs(Math.sin(Math.PI*victory/750))*.72;
          a.lean=Math.sin(victory/120)*.16;
        }else if(p.slowMs>900){
          a.lean+=Math.sin(p.slowMs*.045)*.3*(p.slowMs-900)/300;
        }else if(p.boostMs>0){
          a.lean+=.08*Math.sin(a.stride);
        }
      }
    }
    const hero=models.get(me.id)!,d=hero.meters, theme=region(d),c=palettes[theme];
    const horizon=h*.265, width=Math.min(w*.31,h*.4);
    const depth=(z:number)=>10/(10+z);
    const curve=(s:number)=>Math.sin(s*.072+frame.seed%26)*.63;
    const mid=(z:number)=>w/2+width*((curve(d+z)-curve(d))*(1-depth(z))*.72-hero.lane*.25);
    const X=(lane:number,z:number)=>mid(z)+width*lane*depth(z);
    const Y=(z:number)=>horizon+h*.535*depth(z);
    const sky=g.createLinearGradient(0,0,0,horizon);
    sky.addColorStop(0,c[0]);sky.addColorStop(1,c[1]);g.fillStyle=sky;g.fillRect(0,0,w,h);
    ball("#ffefb9",w*.74,horizon*.47,horizon*.2);
    for(let i=-1;i<12;i++){
      const x=(i*.11-.02)*w+Math.cos(d*.018)*w*.05;
      const hh=horizon*(.18+.39*Math.abs(Math.sin(i*37)));
      if(theme===2){
        rect(i%2?c[2]:c[3],x,horizon-hh,w*.12,hh);
        for(let j=1;j<5;j++)rect(j%2?"#99dffc":"#ffa565",x+w*.02,horizon-hh+j*hh/6,w*.043,2);
      }else{
        poly(i%2?c[2]:c[3],x-w*.23,horizon,x,horizon-hh,x+w*.18,horizon);
        for(let j=0;j<3;j++)ball("#fff9",x+j*10,horizon*(.14+.22*(i%3)),j===1?10:6);
      }
    }
    rect(c[3],0,horizon,w,h);
    const strip=(l:number,r:number,z:number,f:number,color:string)=>poly(color,X(l,z),Y(z),X(r,z),Y(z),X(r,f),Y(f),X(l,f),Y(f));
    for(let i=115;i>=-5;i--){
      const z=i-d%1,f=z+1;
      if(Y(f)>h)continue;
      const n=i+Math.floor(d);
      rect(n%6<3?c[2]:c[4],0,Y(f),w,Y(z)-Y(f)+1);
      strip(-1.64,1.64,z,f,n%4<2?(theme===2?"#56f7ef":"#fa6456"):"#fff4de");
      strip(-1.5,1.5,z,f,n%8<4?c[5]:c[6]);
      if(n%4<2)for(const x of [-.5,.5])strip(x-.018,x+.018,z,f,"#fffad3");
      if(n===TRAIL_LENGTH||n===TRAIL_LENGTH-1)for(let j=0;j<12;j++)
        strip(-1.5+j*.25,-1.25+j*.25,z,f,(j+n)%2?"#fff":"#292440");
      if(n%6===0 && z>0){
        for(const side of [-1,1]){
          const x=X(side*1.97,z),y=Y(z),s=width*depth(z);
          if(x<-s||x>w+s)continue;
          rect("#774830",x-s*.052,y-s*.9,s*.105,s*.9);
          if(theme===0){
            for(let j=0;j<3;j++)poly(["#135857","#188562","#7bd74b"][j],x-s*(.54-j*.09),y-s*(.22+j*.35),x,y-s*(1.32+j*.35),x+s*(.54-j*.09),y-s*(.22+j*.35));
          }else if(theme===1){
            for(const a of [-1,1])poly("#0e9665",x,y-s*.81,x+a*s*.34,y-s*1.34,x+a*s*.77,y-s*.86,x+a*s*.4,y-s*1.02);
            ball("#ffaa3b",x,y-s*.9,.13*s);
          }else{
            rect("#40ebff",x-s*.05,y-s*1.8,.1*s,1.8*s);ball("#ffe778",x,y-s*1.8,.17*s);
          }
        }
      }
    }
    const goal=TRAIL_LENGTH-d;
    if(goal<85){
      const s=width*depth(goal),y=Y(goal),x=mid(goal);
      for(const k of [-1,1])rect("#ffcf3b",x+k*1.47*s-.04*s,y-s*1.54,.08*s,s*1.54);
      rect("#23214c",x-1.54*s,y-s*1.65,s*3.08,.38*s);
      g.textAlign="center";g.fillStyle="#fff";g.font="900 "+s*.27+"px system-ui";g.fillText("FINISH",x,y-s*1.37);
    }
    for(let i=TRAIL_LENGTH/TRAIL_GAP-1;i>0;i--){
      const z=i*TRAIL_GAP-d;
      if(z<0||z>64)continue;
      const {block,pickup,item}=trailRow(frame.seed,i);
      const s=width*depth(z),y=Y(z),x=X(block,z);
      g.save();g.translate(x,y);g.scale(s,s);
      const kind=trailObstacle(i);
      if(kind==="block"){
        rect("#702841",-.38,-.68,.76,.68);rect("#fa3d4c",-.4,-.74,.8,.62);
        for(const j of [-.39,-.13,.13])poly("#fff1cd",j,-.14,j+.105,-.14,j+.25,-.7,j+.14,-.7);
      }else{
        const down=kind==="slide",top=down?-1.03:-.43;
        for(const x of [-.43,.36])rect("#243956",x,top,.07,-top);
        rect("#123251",-.46,top,.92,.39);
        rect(down?"#0974ce":"#098261",-.46,top,.92,.34);
        g.translate(0,top+.17);
        if(down)g.scale(1,-1);
        for(const x of [-.24,0,.24])
          poly("#fff",x-.11,.11,x-.11,0,x,-.11,x+.11,0,x+.11,.11,x,0);
      }
      g.restore();
      const px=X(pickup,z),py=y-s*(.39+(reduced.matches?0:.046*Math.sin(now/155)));
      ball("#fffbe4",px,py,.33*s);ball(item==="shield"?"#1f9eed":"#8746ef",px,py,.29*s);
      g.save();g.translate(px,py);g.scale(s,s);
      if(item==="shield")poly("#fff",0,-.2,.16,-.13,.14,.07,0,.2,-.14,.07,-.16,-.13);
      else poly("#ffec50",0,-.21,-.15,.03,-.02,.03,-.08,.22,.16,-.05,.04,-.05,.12,-.21);
      g.restore();
    }
    const scale=h/20, actors:Model[]=[];
    const unit=Math.min(width*.36,h*.087);
    for(const p of frame.players){
      const model=models.get(p.id)!,z=model.meters-d;
      if(p!==me && (z<.45||z>54||p.finishMs!==null))continue;
      const x=X(model.lane,z),y=Y(z),size=unit*depth(z);
      model.x=(x-w/2)/scale;model.y=((y-h/2)/scale-ORIGIN)/DEPTH;
      model.perspective=depth(z);
      if(p===me&&!reduced.matches){
        effects.draw(p,now,w,h,x,y,size,1.75*(model.jump??0)-.5*(model.slide??0));
      }else if(p.shieldMs>0||p.boostMs>0){
        g.strokeStyle=p.shieldMs?"#a3ffff":"#fff65c";g.lineWidth=3;
        g.beginPath();g.ellipse(x,y-size*(1.1+1.75*(model.jump??0)-.5*(model.slide??0)),size*1.22,size*1.66,0,0,Math.PI*2);g.stroke();
      }
      if(!world){g.save();g.translate(x,y);g.scale(size,size);fallbackRunner(g,model);g.restore();}
      actors.push(model);
    }
    world?.draw(actors,1,0,0,{width:w/scale,height:20,size:unit/scale});
  }
  raf=requestAnimationFrame(tick);
  return ()=>{cancelAnimationFrame(raf);observer.disconnect();layer.removeEventListener("webglcontextlost",lost);world?.dispose();};
}
