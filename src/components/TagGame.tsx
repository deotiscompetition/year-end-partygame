"use client";

import { AvatarArt } from "./AvatarArt";
import dynamic from "next/dynamic";
import { useCallback } from "react";
import type { TagFrame } from "@/game/tag";
import { secondsLeft, useNow, type useRoom } from "@/room/useRoom";

export const TagView = dynamic(() => import("./TagArena").then(module => module.TagArena), {
  ssr: false,
  loading: () => <p role="status" className="p-4 text-center">경기장 준비 중…</p>,
});

export function TagGame({ looks, frame, playerId, send, end, offset }: {
  looks: ReturnType<typeof useRoom>["tagLooks"];
  frame: TagFrame | null;
  playerId: string;
  send: ReturnType<typeof useRoom>["send"];
  end: number | null;
  offset: number;
}) {
  const now = useNow();
  const move = useCallback((x: number, y: number) => {
    send({ t: "tagMove", x, y });
  }, [send]);
  const me = frame?.players.find(player => player.id === playerId);
  const it = frame?.players.find(player => player.it);
  const distance = (p: TagFrame["players"][number]) => me ? Math.hypot(p.x - me.x, p.y - me.y) : Infinity;
  const rival = me?.it
    ? frame?.players.filter(p => !p.it).sort((a, b) => distance(a) - distance(b))[0]
    : it;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-4 py-2 font-bold tabular-nums">
        <span className={me?.it ? "text-berry" : "text-cyan-200"}>
          {!me ? "연결 중…" : me.it ? "내가 술래! 잡으세요" : "술래를 피하세요"}
        </span>
        <span>도망 {(me?.score ?? 0).toFixed(1)}초</span>
        <span className="text-gold">{secondsLeft(end, now, offset)}초</span>
      </div>
      <div className="hidden h-[17dvh] max-h-40 shrink-0 items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_center,#49298b,#151533_78%)] [@media(max-aspect-ratio:3/5)_and_(min-height:600px)]:flex">
        {[me, rival].map((actor, index) => actor && (
          <div key={actor.id} className="flex items-center gap-3">
            {index === 1 && <span className="text-xl font-black italic text-gold">VS</span>}
            <div className="flex flex-col items-center">
              <AvatarArt avatar={looks[actor.id]?.avatar ?? null} base={looks[actor.id]?.avatarBase} className="size-[min(12dvh,29vw,120px)]" />
              <span className={`max-w-[36vw] truncate rounded-full px-3 py-1 text-xs font-bold ${actor.it ? "bg-rose-600" : "bg-cyan-300 text-night"}`}>
                {actor.it ? "술래" : "도망자"} · {index ? actor.name : "나"}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="min-h-0 flex-1"><TagView looks={looks} frame={frame} playerId={playerId} onMove={move} /></div>
    </div>
  );
}
