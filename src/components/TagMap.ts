import { TAG_EDGE } from "@/game/tag";

const zones = [
  ["눈꽃 광장", "#337ea9", "#23568f", "❄"],
  ["별빛 호수", "#4249a0", "#26295f", "✦"],
  ["벚꽃 정원", "#b55492", "#7d376f", "✿"],
  ["솔바람 숲", "#27877b", "#135e59", "▲"],
  ["산호 해변", "#158eac", "#165393", "≈"],
  ["클로버 공원", "#38a16b", "#1c7255", "♣"],
  ["노을 광장", "#cd7850", "#aa4659", "☀"],
  ["달빛 언덕", "#7953bb", "#45358b", "☾"],
  ["포도 농장", "#824f9e", "#592e78", "●"],
  ["꿀벌 들판", "#c89030", "#a36127", "⬡"],
  ["파도 항구", "#147f9e", "#0b6076", "≈"],
  ["장미 공원", "#c04c72", "#883057", "✿"],
  ["민트 정원", "#289c91", "#177570", "✤"],
  ["오로라 광장", "#4467b4", "#353482", "✦"],
  ["단풍 거리", "#c56b42", "#9c3f35", "◆"],
  ["밤하늘 공원", "#7554a8", "#3f3279", "☽"],
] as const;

const columns = 4;
const span = TAG_EDGE * 2;
const sector = span / columns;
const indexAt = (v: number) => Math.max(0,Math.min(columns-1,Math.floor((v+TAG_EDGE)/sector)));
const gridName = (col: number, row: number) => String.fromCharCode(65+col)+(row+1);

export function areaAt(x:number, y:number) {
  const col = indexAt(x), row = indexAt(y);
  const [name, color] = zones[row*columns+col];
  return {id:gridName(col,row), name, color};
}

// 3D 코트와 대체 화면은 같은 지도를 사용한다. 점선 길은 양방향으로 이어지며 충돌하지 않는다.
export function courtMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 2048;
  const g = canvas.getContext("2d")!;
  const pixels = canvas.width / (span * 1.1);
  g.translate(canvas.width/2,canvas.height/2);
  g.scale(pixels,pixels);
  g.fillStyle="#142445";
  g.fillRect(-span,-span,2*span,2*span);
  g.textAlign="center";
  g.textBaseline="middle";

  zones.forEach(([ ,light,dark,icon],i)=>{
    const col = i%columns, row = Math.floor(i/columns);
    g.save();
    g.translate(col*sector-TAG_EDGE,row*sector-TAG_EDGE);
    g.scale(sector/40,sector/40);
    const gradient = g.createLinearGradient(0,0,32,40);
    gradient.addColorStop(0,light);
    gradient.addColorStop(1,dark);
    g.fillStyle=gradient;
    g.fillRect(-.05,-.05,40.1,40.1);
    for(let y=0;y<10;y++) for(let x=0;x<10;x++){
      g.fillStyle = (x+y)%2 ? "#ffffff09" : "#091b370d";
      g.beginPath();
      g.roundRect(x*4+.06,y*4+.06,3.88,3.88,.28);
      g.fill();
      g.fillStyle="#ffffff3b";
      g.fillRect(x*4-.08,y*4-.08,.16,.16);
      if (x===0 || y===0 || x===9 || y===9 || (x+y*3+i)%4) continue;
      g.font="bold 1.65px system-ui";
      g.fillStyle="#ffffff32";
      g.fillText(icon,x*4+2,y*4+2);
    }
    // 각 구역의 중앙 교차로와 원형 구역 표식.
    g.strokeStyle="#e2ffff17";
    g.lineWidth=3;
    g.beginPath();
    g.moveTo(20,0);g.lineTo(20,40);
    g.moveTo(0,20);g.lineTo(40,20);
    g.stroke();
    for(const radius of [6.6,5.9]){
      g.beginPath();
      g.arc(20,20,radius,0,Math.PI*2);
      g.strokeStyle="#ffffff56";
      g.lineWidth=radius === 6.6 ? .18 : .09;
      g.stroke();
    }
    g.fillStyle=dark+"dc";
    g.fill();
    g.fillStyle="#ffffff70";
    g.font="900 5px system-ui";
    g.fillText(gridName(col,row),20,20);
    g.translate(20,20);
    for(let side=0;side<4;side++){
      g.rotate(Math.PI/2);
      g.fillStyle="#ffffff72";
      for(const y of [-17,-15.9,-9]){
        g.beginPath();
        g.moveTo(-.86,y+.44);g.lineTo(0,y-.17);g.lineTo(.86,y+.44);
        g.lineWidth=.28;g.strokeStyle="#ffffff66";g.stroke();
      }
      g.fillStyle="#07173438";
      g.fillRect(-20,-20,40,.82);
      g.fillStyle="#c4ffff87";
      for(let x=-19;x<20;x+=2)g.fillRect(x-.55,-19.92,1.1,.11);
    }
    g.restore();
  });
  g.strokeStyle="#ffd975";
  g.lineWidth=.48;
  g.strokeRect(-TAG_EDGE,-TAG_EDGE,span,span);
  return canvas;
}

// 개인 화면에는 지형과 자신의 위치만 표시한다.
export function drawLocator(ctx:CanvasRenderingContext2D, x:number, y:number, side:number) {
  const area=areaAt(x,y);
  const cell=side/columns;
  ctx.fillStyle="#091631e8";
  ctx.beginPath();
  ctx.roundRect(0,0,side+10,side+10,9);
  ctx.fill();
  ctx.translate(5,5);
  zones.forEach((zone,i)=>{
    const col=i%columns, row=Math.floor(i/columns);
    ctx.fillStyle=zone[1];
    ctx.fillRect(col*cell+1,row*cell+1,cell-2,cell-2);
  });
  ctx.lineWidth=1.6;
  ctx.strokeStyle="#fff";
  ctx.strokeRect(indexAt(x)*cell,indexAt(y)*cell,cell,cell);
  ctx.beginPath();
  ctx.arc(side*(.5+x/span),side*(.5+y/span),Math.max(3,cell*.24),0,Math.PI*2);
  ctx.fillStyle="#ffe24e";
  ctx.fill();
  ctx.strokeStyle="#321b08";
  ctx.stroke();
  ctx.font="bold 12px system-ui";
  ctx.textAlign="left";
  const label=area.id+"  "+area.name;
  ctx.fillStyle="#091631e8";
  ctx.beginPath();
  ctx.roundRect(-5,side+9,ctx.measureText(label).width+16,23,7);
  ctx.fill();
  ctx.fillStyle="#fff";
  ctx.fillText(label,3,side+20);
}
