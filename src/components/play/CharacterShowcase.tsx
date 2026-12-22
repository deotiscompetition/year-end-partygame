import { useState, type CSSProperties } from "react";
import { AvatarArt } from "@/components/AvatarArt";
import { decodeStyle, styleColor, type AvatarBase } from "@/game/avatar";
import css from "./CharacterShowcase.module.css";

export function CharacterShowcase({ avatar, base, rank }: {
  avatar:string|null; base:AvatarBase; rank?:number|null;
}) {
  const [count, setCount] = useState(0);
  const lobby = rank === undefined;
  const podium = rank != null && rank > 0 && rank <= 3;
  const tone = podium ? ["#ffcc45","#bce5ff","#ffa17b"][rank-1] : styleColor(decodeStyle(base));
  return <button className={css.stage} type="button" aria-label="내 캐릭터 응원하기"
    onClick={()=>setCount(n=>n+1)} data-lobby={lobby} data-podium={podium}
    style={{"--tone":tone} as CSSProperties}>
    <span className={css.halo}/>
    <span className={css.pedestal}/>
    <span className={css.shadow}/>
    <svg viewBox="0 0 100 100" aria-hidden className={css.sky}>
      {[[14,32,1.3],[86,24,1],[8,63,.8],[94,56,.7],[25,17,.65],[81,76,.85],[18,80,.52],[69,12,.55]].map(([x,y,s],i)=>
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`}>
          <path className={css.star} style={{animationDelay:-i*.63+"s"}} d="M0 -3Q.4 -.4 2.4 0Q.4 .4 0 3Q-.4 .4 -2.4 0Q-.4 -.4 0 -3" fill={i%2?"#fff19c":"#aafcff"}/>
        </g>)}
    </svg>
    <span key={count} className={count ? (count%2?css.hop:css.dance) : css.enter}>
      <AvatarArt avatar={avatar} base={base} motion={podium?"cheer":lobby||!rank?"idle":"bow"} className="size-full"/>
      {(count>0 || podium) && <span aria-hidden className={css.burst}>
        {Array.from({length:12},(_,i)=><i key={i} style={{"--r":(i*30+15)+"deg", "--d":(i%3)*50+"ms"} as CSSProperties}/>)}
      </span>}
    </span>
  </button>;
}