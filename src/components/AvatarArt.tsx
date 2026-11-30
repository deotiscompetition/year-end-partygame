"use client";

import { memo, useEffect, useRef } from "react";
import { AVATAR_PALETTE, AVATAR_SIZE, type AvatarBase } from "@/game/avatar";

export const AvatarArt = memo(function AvatarArt({ avatar, base = "male", className }: {
  avatar: string | null; base?: AvatarBase; className: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!avatar || !context) return;
    context.clearRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    for (let cell = 0; cell < avatar.length; cell += 1) {
      const paint = AVATAR_PALETTE[Number(avatar[cell]) - 1];
      if (!paint) continue;
      context.fillStyle = paint[1];
      context.fillRect(cell % AVATAR_SIZE, Math.floor(cell / AVATAR_SIZE), 1, 1);
    }
  }, [avatar]);

  return (
    <span aria-hidden className={`relative block ${className}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" fill="#9ca3af" preserveAspectRatio="xMidYMid meet">
        {base === "female" ? (
          <path d="M17 98c0-13 8-20 19-24l5-2c-9-6-14-17-14-31 0-19 10-31 23-31s23 12 23 31c0 14-5 25-14 31l5 2c11 4 19 11 19 24v2H17v-2Zm10-48c-6-6-5-24 1-34 5-9 13-14 23-14S69 7 74 16c6 10 7 28 1 34 1-18-5-34-24-34S26 32 27 50Z" />
        ) : (
          <path d="M15 98c1-14 10-21 21-25l7-3c-8-6-13-17-13-31 0-19 9-31 20-31s20 12 20 31c0 14-5 25-13 31l7 3c11 4 20 11 21 25v2H15v-2ZM30 36c0-18 8-29 20-29s20 11 20 29v7H30v-7Z" />
        )}
      </svg>
      <canvas ref={canvas} width={AVATAR_SIZE} height={AVATAR_SIZE} className="absolute inset-0 size-full" style={{ imageRendering: "pixelated" }} />
    </span>
  );
});
