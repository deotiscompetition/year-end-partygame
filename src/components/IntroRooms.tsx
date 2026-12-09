"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { QrImage } from "@/components/shared";
import type { PublicRoom } from "@/game/protocol";

const REFRESH_MS = 60000;
/** 자동 갱신은 30분 뒤 멈춥니다. 켜 둔 화면이 요청을 계속 만들지 않게 합니다. */
const MAX_REFRESH = 30;
const noSubscribe = () => () => {};

/** 참여 가능한 게임방을 안내 페이지에 표시합니다. */
export function IntroRooms() {
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");

  useEffect(() => {
    let active = true;
    let count = 0;
    const load = async () => {
      try {
        const response = await fetch("/api/public/rooms");
        const data = (await response.json()) as { rooms: PublicRoom[] };
        if (active && response.ok) setRooms(data.rooms);
      } catch {
        // 목록을 못 받아도 인사말은 그대로 보여 줍니다.
      }
    };
    void load();
    const id = setInterval(() => {
      if (document.hidden) return;
      count += 1;
      if (count >= MAX_REFRESH) clearInterval(id);
      void load();
    }, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  if (rooms.length === 0) return null;
  return (
    <section
      aria-label="입장 QR"
      className="neon-frame flex flex-col gap-4 p-5 sm:p-7"
      style={{ "--glow": "#ff2fd0" } as React.CSSProperties}
    >
      <div>
        <h2 className="neon-text text-2xl font-black">참여 가능한 방</h2>
        <p className="mt-1 text-sm text-mist">행사장 화면에서 입장 코드를 확인한 뒤 QR로 접속하세요.</p>
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rooms.map(room => (
          <li key={room.code}>
            <a href={`/play/?room=${room.code}`} className="flex h-full flex-col items-center gap-3 rounded-xl border border-line bg-panel/70 p-4 text-center hover:border-gold">
              <span className="line-clamp-2 w-full font-bold break-keep">{room.title}</span>
              <QrImage value={`${origin}/play/?room=${room.code}`} size={190} label={`${room.title} 입장 QR`} />
              <span className="text-xs text-mist">눌러서 바로 입장</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
