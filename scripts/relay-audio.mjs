// 120 BPM 운동회 응원 루프. 3초·4초·4.5초에 짧은 박수 세 번.
import {writeFileSync} from "node:fs";
import {RELAY_BEATS, RELAY_PERIOD} from "../src/game/relay.ts";
const rate=24000, length=rate*RELAY_PERIOD/1000;
const wav=Buffer.alloc(44+length*2);
wav.write("RIFF"); wav.writeUInt32LE(wav.length-8,4); wav.write("WAVEfmt ",8);
wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
wav.writeUInt32LE(rate,24); wav.writeUInt32LE(rate*2,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
wav.write("data",36); wav.writeUInt32LE(length*2,40);
let seed=21,prev=0;
for(let i=0;i<length;i++){
  const t=i/rate, step=Math.floor(t*2), a=t%0.5;
  const noise=(seed=seed*16807%2147483647)/1073741824-1;
  const hi=noise-prev;prev=noise;
  let v=0;
  if(RELAY_BEATS.includes(step*500)){
    for(const delay of [0,0.012,0.027,0.045]){
      if(a>=delay)v+=hi*.34*Math.exp(-(a-delay)*35);
    }
    v+=.26*Math.sin(2*Math.PI*880*a)*Math.exp(-17*a);
  }else if(step!==7){
    v+=.24*Math.sin(2*Math.PI*(56*a+1.4*(1-Math.exp(-40*a))))*Math.exp(-12*a);
    v+=.13*Math.sin(2*Math.PI*[220,277,330,440,330,554,440,440,440,440,330,277][step]*a)*Math.exp(-8*a);
    v+=.06*hi*Math.exp(-a*42);
  }
  wav.writeInt16LE(Math.round(30800*Math.tanh(v)),44+i*2);
}
writeFileSync(new URL("../public/audio/relay.wav",import.meta.url),wav);