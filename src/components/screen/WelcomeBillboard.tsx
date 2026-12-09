import { Lightbulb, Star } from "lucide-react";
import type { CSSProperties } from "react";
import { QrImage } from "@/components/shared";
import type { StageView } from "@/game/protocol";

const CYAN = "#00e5ff";
const PINK = "#ff2fd0";
const YELLOW = "#ffd400";
const TICKER_SEC_PER_CHAR = 0.32;
const glow = (color: string) => ({ "--glow": color }) as CSSProperties;

export function WelcomeBillboard({ stage, origin }: { stage: StageView; origin: string }) {
  const message = stage.billboardTicker;
  const duration = Math.max(8, Math.round(message.length * TICKER_SEC_PER_CHAR));
  const maxLineLength = Math.max(...stage.billboardLines.map(line => [...line].length), 1);
  const headlineSize = `clamp(1.25rem, ${55 / maxLineLength}vw, 5rem)`;
  const playUrl = `${origin}/play/?room=${stage.code}`;

  return (
    <main className="neon-board flex h-dvh flex-col gap-4 overflow-hidden p-4 md:gap-5 md:p-5">
      <div className="flex min-h-0 flex-1 flex-col gap-4 md:flex-row md:gap-5">
        <section className="marquee flex min-h-0 min-w-0 flex-[1.55] flex-col items-center justify-center gap-[2vh] px-3 text-center">
          <div className="flex items-center gap-4" aria-hidden>
            <Star className="neon-icon size-[6vmin]" style={glow(PINK)} />
            <Lightbulb className="neon-icon neon-flicker size-[10vmin]" style={glow(YELLOW)} />
            <Star className="neon-icon size-[6vmin]" style={glow(CYAN)} />
          </div>
          <h1 className="flex w-full flex-col gap-[1.5vh] font-black leading-tight break-keep">
            {stage.billboardLines.map((line, index) => (
              <span key={index} className={`neon-text ${index === 2 ? "neon-flicker" : ""}`} style={{ ...glow([CYAN, PINK, YELLOW][index]), fontSize: headlineSize }}>{line}</span>
            ))}
          </h1>
        </section>
        <section className="neon-frame flex min-h-0 min-w-0 flex-1 flex-col items-center gap-3 p-4 md:gap-5 md:p-5" style={glow(PINK)}>
          <h2 className="neon-text text-center text-[2.5vmin] font-black" style={glow(PINK)}>QR을 찍어 입장하세요</h2>
          <div className="my-auto flex flex-col items-center gap-2">
            <p className="neon-text text-[2.4vmin] font-bold" style={glow(CYAN)}>{stage.entryCode || stage.code}</p>
            <div className="w-[28vmin] max-w-full [&_img]:h-auto [&_img]:w-full">
              <QrImage value={playUrl} size={320} label="참가자 입장 QR" />
            </div>
          </div>
        </section>
      </div>
      <section className="neon-frame shrink-0 overflow-hidden py-[2vh]" style={glow(CYAN)} aria-label="전광판 안내 문구">
        <p className="sr-only">{message}</p>
        <div className="ticker neon-text text-[7vmin] font-black" style={{ ...glow(YELLOW), animationDuration: `${duration}s` }} aria-hidden>
          <span>{message}</span>
          <span className="ticker-copy">{message}</span>
        </div>
      </section>
    </main>
  );
}
