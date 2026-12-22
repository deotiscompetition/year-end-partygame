"use client";

import { Headwear, Prop, Tailoring } from "./Wardrobe";
import css from "./AvatarArt.module.css";
import { expressions } from "@/game/expressions";
import { memo, useEffect, useRef, useId } from "react";
import { AVATAR_PALETTE, AVATAR_SIZE, decodeStyle, styleColor, type AvatarBase, type Style } from "@/game/avatar";

// Face centers in the four quadrants of the costume sheet, in percent.
const suits = {
  cat: ["0% 0%", 52.6, 44.5],
  bunny: ["100% 0%", 44, 45.6],
  bear: ["0% 100%", 52.4, 41.4],
  dino: ["100% 100%", 44.6, 42.8],
  dog: ["0% 0%", 51, 42], fox: ["100% 0%", 46.5, 42],
  panda: ["0% 100%", 51, 39], koala: ["100% 100%", 45, 39],
  tiger: ["0% 0%", 52, 44], lion: ["100% 0%", 46, 44],
  penguin: ["0% 100%", 52, 40], owl: ["100% 100%", 46, 40],
  frog: ["0% 0%", 52, 41], chick: ["100% 0%", 47, 42],
  pig: ["0% 100%", 52, 39], cow: ["100% 100%", 47, 39],
  sheep: ["0% 0%", 51, 41], deer: ["100% 0%", 45, 41],
  shark: ["0% 100%", 53, 39], dragon: ["100% 100%", 46, 39],
} as const;

export function FacePaint({ avatar }: { avatar: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    for (let cell = 0; cell < avatar.length; cell++) {
      const paint = AVATAR_PALETTE[Number(avatar[cell]) - 1];
      if (!paint) continue;
      context.fillStyle = paint[1];
      context.fillRect(cell % AVATAR_SIZE, Math.floor(cell / AVATAR_SIZE), 1, 1);
    }
  }, [avatar]);
  return <canvas ref={canvas} width={AVATAR_SIZE} height={AVATAR_SIZE} className="pointer-events-none absolute inset-0 size-full" style={{ imageRendering: "pixelated" }} />;
}

function Accessories({ style, x }: { style: Style; x: number }) {
  const id = useId();
  const { clothes, hat, item, color, suit } = style;
  if (clothes === "basic" && color === "default" && hat === "none" && item === "none") return null;
  const tint = styleColor(style);
  const cloth = `url(#${id})`;
  const trim = `url(#${id}-gold)`;
  return (
    <svg viewBox="-50 0 100 100" className="pointer-events-none absolute inset-0 size-full overflow-visible">
      <defs>
        <radialGradient id={id} cx=".38" cy=".25" r=".8">
          <stop stopColor="#fffdf8" /><stop offset=".37" stopColor={tint} />
          <stop offset=".65" stopColor={tint} /><stop offset="1" stopColor="#39244c" />
        </radialGradient>
        <linearGradient id={id + "-gold"} x2="0" y2="1">
          <stop stopColor="#fffca7" /><stop offset=".43" stopColor="#ffcc2b" /><stop offset="1" stopColor="#d56108" />
        </linearGradient>
        <radialGradient id={id+"-glove"} cx=".32" cy=".24" r=".78">
          <stop stopColor="#fffaf1"/><stop offset=".58" stopColor="#ffdbb4"/><stop offset="1" stopColor="#d38464"/>
        </radialGradient>
      </defs>
      <g transform={`translate(${x - 50} ${suits[suit][0].endsWith(" 100%") ? -4 : 0})`}>
        {(clothes !== "basic" || color !== "default") && <g fill={cloth} stroke="#40224044" strokeWidth=".5">
          <path d="M-12 60Q-17 60 -21 67L-15 71L-12 69L-13 81Q0 85 13 81L12 69L15 71L21 67Q17 60 12 60Q0 64 -12 60Z" />
          <Tailoring kind={clothes} cloth={cloth} gold={trim} />
          {clothes === "tee" && <path fill="white" d="M0 66L2 69L6 69L3 72L4 76L0 74L-4 76L-3 72L-6 69L-2 69Z" />}
          {clothes === "overalls" && <>
            <path fill="#fff1ca" d="M-11 61Q0 64 11 61V72H-11Z" />
            <path d="M-9 61H-5V68H5V61H9V73L14 76V85H1L0 82L-1 85H-14V76L-9 73Z" />
            <circle cx="-7" cy="69" r="1.5" fill={trim} /><circle cx="7" cy="69" r="1.5" fill={trim} />
            <path d="M-5 73H5V78Q0 82 -5 78Z" fill="#17275c55" stroke="#fff9" />
          </>}
          {clothes === "dress" && <>
            <path d="M-10 70L-19 84Q-12 89 -6 86Q0 90 6 86Q12 89 19 84L10 70Z" fill="white" />
            <path d="M-10 70L-19 82Q-12 87 -6 84Q0 88 6 84Q12 87 19 82L10 70Z" />
            <path d="M-10 70H10" stroke="#fff8e0" strokeWidth="2" />
            <path d="M-5 66L5 73V66L-5 73Z" fill={trim} />
          </>}
        </g>}
        <g className={css.hat}><g transform={`translate(0 ${suit === "bunny" ? 5 : 2}) rotate(-7)`}>
          <Headwear kind={hat} cloth={cloth} gold={trim} />
          {hat === "cap" && <>
            <path fill={cloth} stroke="#2a204750" d="M-17 21Q-18 4 0 4Q16 4 17 21Z" />
            <ellipse cy="20" cx="4" rx="20" ry="4" fill={cloth} stroke="#34215955" />
            <circle cy="11" r="4" fill="white" /><circle cy="11" r="2.5" fill={tint} />
          </>}
          {hat === "crown" && <g fill={trim} stroke="#c67810" strokeWidth=".6">
            <path d="M-12 20L-16 5L-7 12L0 1L7 12L16 5L12 20Q0 23 -12 20Z" />
            <path d="M-12 18Q0 20 12 18" fill="none" stroke="#fff5ad" strokeWidth="2" />
            <circle cy="13" r="3" fill="#ff4076" /><circle cx="-16" cy="5" r="2" /><circle cx="16" cy="5" r="2" /><circle cy="1" r="2" />
          </g>}
          {hat === "party" && <>
            <path d="M-12 22L0 0L12 22Q0 27 -12 22Z" fill={cloth} />
            <path d="M-8 17L6 12M-4 9L2 6" stroke="#fff1a1" strokeWidth="3" />
            <circle r="4" fill={trim} />
          </>}
        </g></g>
        {item !== "none" && <g transform="translate(20 70) rotate(17)"><g className={css.prop}>
          <Prop kind={item} gold={trim} />
          {item === "hammer" && <>
            <rect x="-2" y="-21" width="4" height="25" rx="2" fill="#a95b22" />
            <rect x="-12" y="-32" width="24" height="16" rx="4" fill="#ef364a" stroke="#ac1b45" />
            {[-12,8].map(n => <rect key={n} x={n} y="-33" width="4" height="18" rx="2" fill={trim} />)}
            <path fill={trim} d="M0 -30L2 -26L6 -26L3 -22L4 -18L0 -21L-4 -18L-3 -22L-6 -26L-2 -26Z" />
          </>}
          {item === "flower" && <>
            <path stroke="#308c39" strokeWidth="2.5" d="M0 3V-21" />
            <path fill="#7de03c" d="M0 -6Q-10 -6 -10 -14Q0 -14 0 -6Q1 -15 10 -14Q9 -6 0 -6" />
            {Array.from({ length: 6 }, (_, i) => <ellipse key={i} transform={`rotate(${60*i} 0 -23)`} cy="-30" rx="4.6" ry="6" fill="#ff8dba" stroke="#d93a80" />)}
            <circle cy="-23" r="6" fill={trim} />
          </>}
          {item === "icecream" && <>
            <path fill={trim} stroke="#c57b35" d="M-8 -18H8L0 3Z" />
            <circle cy="-22" r="10" fill="#ff9fc4" stroke="#bb527a" />
            <ellipse cy="-18" rx="10" ry="4" fill="#fff4be" />
            <circle cy="-32" r="3" fill="#ec2c50" />
          </>}
          <ellipse cx="-1" cy="-1" rx="5" ry="4.5" fill={`url(#${id}-glove)`} stroke="#ac675b" strokeWidth=".5" />
        </g></g>}
      </g>
    </svg>
  );
}

const presets = new Set(expressions.map(face=>face.drawing));
export const AvatarArt = memo(function AvatarArt({ avatar, base, className, motion="still", delay=0 }: {
  avatar: string | null; base?: AvatarBase; className: string;
  motion?: "still" | "idle" | "play" | "cheer" | "bow"; delay?: number;
}) {
  const style = decodeStyle(base);
  const [position, x, y] = suits[style.suit];
  const sheet = Math.floor(Object.keys(suits).indexOf(style.suit) / 4);
  return (
    <span aria-hidden className={`relative block ${className} ${css.art}`} data-motion={motion} style={{ "--phase": delay+"ms" } as React.CSSProperties}>
      <span className={css.body} style={{
      backgroundImage: sheet ? `url(/animals-${sheet}.webp)` : "url(/tag-suits.png)", backgroundSize: "200% 200%", backgroundPosition: position,
    }}>
      <Accessories style={style} x={x} />
      <span className="absolute h-[16%] w-[24%] -translate-1/2" style={{ left: x + "%", top: y + "%" }}>
        {avatar ? (motion!=="still" && presets.has(avatar) ? <>
          <span className={css.presetEyes}><FacePaint avatar={avatar}/></span>
          <span className={css.presetMouth}><FacePaint avatar={avatar}/></span>
        </> : <FacePaint avatar={avatar} />) : (
          <svg viewBox="0 0 100 66" className="size-full overflow-visible" fill="#31182c">
            <g fill="#ff6476" opacity=".48">
              <ellipse cx="9" cy="45" rx="11" ry="5.5"/><ellipse cx="91" cy="45" rx="11" ry="5.5"/>
            </g>
            <g className={css.eyes}>
              {[20,80].map(cx=><g key={cx}>
                <ellipse cx={cx} cy="27" rx="8.7" ry="12"/>
                <ellipse cx={cx+.6} cy="33" rx="5.6" ry="3.8" fill="#894151"/>
                <circle cx={cx-2.8} cy="21.8" r="3.7" fill="white"/>
                <circle cx={cx+3.2} cy="30" r="1.7" fill="#fff4ce"/>
              </g>)}
            </g>
            {motion==="cheer" ? <><path d="M36 40Q50 43 64 40Q61 59 50 59Q39 59 36 40"/><path d="M42 52Q50 47 58 52Q50 62 42 52" fill="#ff8895"/></>
              : <path d="M39 41Q50 53 61 41" fill="none" stroke="#421d36" strokeWidth="5" strokeLinecap="round" />}
          </svg>
        )}
      </span>
      </span>
    </span>
  );
});
