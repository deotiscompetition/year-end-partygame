"use client";

import { memo, useEffect, useRef } from "react";
import { AVATAR_PALETTE, AVATAR_SIZE, outfitKey, type AvatarBase } from "@/game/avatar";

// Face centers in the four quadrants of the costume sheet, in percent.
const suits = {
  cat: ["0% 0%", 52.6, 44.5],
  bunny: ["100% 0%", 44, 45.6],
  bear: ["0% 100%", 52.4, 41.4],
  dino: ["100% 100%", 44.6, 42.8],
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

export const AvatarArt = memo(function AvatarArt({ avatar, base, className }: {
  avatar: string | null; base?: AvatarBase; className: string;
}) {
  const [position, x, y] = suits[outfitKey(base)];
  return (
    <span aria-hidden className={`relative block ${className}`} style={{
      backgroundImage: "url(/tag-suits.png)", backgroundSize: "200% 200%", backgroundPosition: position,
    }}>
      <span className="absolute h-[16%] w-[24%] -translate-1/2" style={{ left: x + "%", top: y + "%" }}>
        {avatar ? <FacePaint avatar={avatar} /> : (
          <svg viewBox="0 0 100 66" className="size-full" fill="#281323">
            <ellipse cx="19" cy="29" rx="6" ry="9" /><ellipse cx="81" cy="29" rx="6" ry="9" />
            <path d="M39 41Q50 53 61 41" fill="none" stroke="#281323" strokeWidth="5" strokeLinecap="round" />
          </svg>
        )}
      </span>
    </span>
  );
});
