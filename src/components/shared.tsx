"use client";
import { isArena } from "@/game/engine";

import {
  ArrowLeftRight, Brain, Calculator, Footprints, Grid3x3, Hammer, Keyboard, LockKeyhole, MoveHorizontal, Music, Palette, Piano, Pointer, Scale, Scissors, Thermometer, Vibrate, X, Zap,
  Cherry, Droplets, Flag, Sprout, type LucideIcon,
} from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import catalog from "@/content/games.json";
import type { ConnectionEnd } from "@/room/useRoom";
import type { GameDef } from "@/game/engine";
import { withDuration, type Phase, type StageView } from "@/game/protocol";

export const games = catalog.games as GameDef[];
export const gameById = (id: string | null) => games.find(game => game.id === id);
/** 관리자가 정한 시간까지 반영한 현재 게임 */
export function stageGame(stage: StageView): GameDef | undefined {
  const def = gameById(stage.gameId);
  return def && withDuration(def, stage.durations);
}

export const PHASE_LABELS: Record<Phase, string> = {
  lobby: "입장 대기",
  select: "게임 선택",
  rules: "룰 안내",
  countdown: "시작 직전",
  playing: "게임 중",
  result: "라운드 결과",
  final: "종료",
};

const ICONS: Record<string, LucideIcon> = {
  Cherry, Droplets, Flag, Sprout,
  ArrowLeftRight, Brain, Calculator, Footprints, Grid3x3, Hammer, Keyboard, LockKeyhole, MoveHorizontal, Music, Palette, Piano, Pointer, Scale, Scissors, Thermometer, Vibrate, X, Zap,
};

export function GameIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Pointer;
  return <Icon aria-hidden className={className} />;
}

const artPositions: Record<string, string> = {
  keys: "left top", rhythm: "right top", mole: "left bottom", race: "right bottom", relay: "right bottom", trail: "right bottom",
};

const atlas = [
  "tap", "shake", "rub", "gauge",
  "tilt", "typing", "reflex", "oddEven",
  "leftRight", "stroop", "rps", "times",
  "order", "memory", "updown",
];

export function GameArt({ game, compact = false, screen = false }: { game: GameDef; compact?: boolean; screen?: boolean }) {
  const position = artPositions[game.id];
  const tile = atlas.indexOf(game.id);
  const field = game.kind === "field" || game.kind === "territory";
  if (!position && tile < 0 && !isArena(game.kind) && !field) {
    return <GameIcon name={game.icon} className={compact ? "size-6 shrink-0 text-gold" : screen ? "size-48 text-gold" : "size-20 text-gold"} />;
  }
  const size = compact ? "w-14 shrink-0 rounded-lg" : screen ? "w-[36%] rounded-3xl" : "w-[min(65vw,33dvh)] rounded-2xl";
  if (field) return <span aria-hidden className={`block ${size}`} style={{ aspectRatio:"3/2", background:`url(/field-${game.id}.svg) center/cover` }} />;
  if(game.kind==="blaster")return <span aria-hidden className={size} style={{aspectRatio:"2",background:"url(/blaster.webp) center/cover"}}/>;
  if(game.kind==="flight")return <span aria-hidden className={size} style={{aspectRatio:"2",background:"url(/flight.svg) center/cover"}}/>;
  if (game.kind === "wall" || game.kind === "lava" || game.kind === "zombie") {
    const theme = {
      wall: ["#57e9ff", "#364bc6", "right top"],
      lava: ["#ffc043", "#d3224d", "left bottom"],
      zombie: ["#adff69", "#266753", "right bottom"],
    }[game.kind];
    return <span aria-hidden className={`block overflow-hidden ${size}`} style={{
      aspectRatio:"3/2", background:`repeating-linear-gradient(135deg,#fff2 0 6%,transparent 6% 12%),linear-gradient(${theme[0]},${theme[1]})`
    }}><span className="mx-auto block h-full aspect-square" style={{backgroundImage:"url(/tag-suits.png)",backgroundSize:"200% 200%", backgroundPosition:theme[2]}} /></span>;
  }
  if (game.kind === "water" || game.kind === "drive") return <span aria-hidden className={`block ${size}`} style={{
    aspectRatio: "2", backgroundImage: "url(/water-drive.webp)", backgroundSize: "100% 200%",
    backgroundPosition: game.kind === "water" ? "center top" : "center bottom",
  }} />;
  if (tile >= 0) return <span aria-hidden className={`block ${size}`} style={{
    aspectRatio: "3/2", backgroundImage: "url(/game-atlas.webp)", backgroundSize: "400% 400%",
    backgroundPosition: `${tile % 4 * 100 / 3}% ${Math.floor(tile / 4) * 100 / 3}%`,
  }} />;
  return <span aria-hidden className={`block ${size}`} style={position
    ? { aspectRatio: "3/2", backgroundImage: "url(/game-art.png)", backgroundSize: "200% 200%", backgroundPosition: position }
    : { aspectRatio: compact ? "3/2" : "2.3", backgroundImage: "url(/tag-party.png)", backgroundSize: "cover", backgroundPosition: "center" }
  } />;
}

export const categoryLabel = (category: string) => (category === "speed" ? "순발력" : "두뇌");

export function QrImage({ value, size, label }: { value: string; size: number; label: string }) {
  const [source, setSource] = useState("");
  useEffect(() => {
    let active = true;
    if (value) void QRCode.toDataURL(value, { width: size, margin: 1, errorCorrectionLevel: "M" }).then(url => { if (active) setSource(url); });
    return () => { active = false; };
  }, [value, size]);
  if (!source) return <div style={{ width: size, height: size }} className="rounded-xl bg-white/10" />;
  // eslint-disable-next-line @next/next/no-img-element -- 브라우저에서 만든 data URL입니다.
  return <img src={source} width={size} height={size} alt={label} className="rounded-xl bg-white" />;
}

/** 방이 닫혔거나 재접속을 멈춘 화면. 다시 연결은 사용자가 눌렀을 때만 시도합니다. */
export function ConnectionEnded({ ended, onRetry }: { ended: ConnectionEnd; onRetry: () => void }) {
  if (ended === "closed") return <Notice title="방이 닫혔어요">이용 시간이 끝났거나 관리자가 닫은 방이에요.</Notice>;
  if (ended === "kicked") return <Notice title="진행자가 퇴장 처리했어요">참여하려면 진행자에게 확인한 뒤 초대 링크를 다시 열어 주세요.</Notice>;
  const message = {
    replaced: ["다른 탭에서 게임을 이어가고 있어요", "이 탭에서 이어 하면 다른 탭의 조작은 멈춰요.", "이 탭에서 이어하기"],
    attempts: ["입장 코드 확인이 필요해요", "입장 코드를 여러 번 잘못 입력했어요. 진행자에게 코드를 확인한 뒤 잠시 후 다시 시도해 주세요.", "입장 화면으로 돌아가기"],
    lost: ["연결이 끊겼어요", "인터넷 연결을 확인한 뒤 다시 시도해 주세요.", "다시 연결"],
  }[ended];
  return (
    <Notice title={message[0]}>
      <p className="mx-auto max-w-sm">{message[1]}</p>
      <button type="button" onClick={onRetry} className="mt-4 rounded-lg bg-gold px-5 py-3 font-bold text-night">{message[2]}</button>
    </Notice>
  );
}

export function Notice({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      {children && <div className="text-mist">{children}</div>}
    </main>
  );
}
