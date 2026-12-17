"use client";

import { useRef, useState, type PointerEvent } from "react";
import { AvatarArt, FacePaint } from "@/components/AvatarArt";
import { AVATAR_PALETTE, AVATAR_SIZE, BLANK_AVATAR, decodeStyle, encodeStyle, styleColor, type Style, type AvatarBase } from "@/game/avatar";

const tabs = { suit: "동물", clothes: "옷", hat: "모자", color: "색상", item: "아이템", face: "얼굴" };
const choices = {
  suit: { cat: "고양이", bunny: "토끼", bear: "곰", dino: "공룡" },
  clothes: { basic: "기본", tee: "별 티셔츠", overalls: "멜빵바지", dress: "원피스" },
  hat: { none: "벗기", cap: "볼캡", crown: "왕관", party: "고깔모자" },
  color: { default: "기본색", red: "코랄", blue: "파랑", purple: "보라", yellow: "노랑", mint: "민트" },
  item: { none: "빈손", hammer: "망치", flower: "꽃", icecream: "아이스크림" },
} satisfies { [K in keyof Style]: Record<Style[K], string> };

type Point = { x: number; y: number };

export function AvatarEditor({ avatar, avatarBase, connected, onSave, onClose }: {
  avatar: string | null; avatarBase: AvatarBase; connected: boolean; onSave: (drawing: string | null, base: AvatarBase) => boolean; onClose: () => void;
}) {
  const [drawing, setDrawing] = useState(avatar ?? BLANK_AVATAR);
  const [base, setBase] = useState<AvatarBase>(avatarBase);
  const [tab, setTab] = useState<keyof typeof tabs>("suit");
  const style = decodeStyle(base);
  const [ink, setInk] = useState(8);
  const pointer = useRef<{ id: number; point: Point } | null>(null);
  const [requested, setRequested] = useState<{ face: string | null; suit: AvatarBase }>();
  const nextAvatar = drawing === BLANK_AVATAR ? null : drawing;

  function draw(event: PointerEvent<HTMLDivElement>, first = false) {
    const target = event.currentTarget;
    if (!first && pointer.current?.id !== event.pointerId) return;
    if (first && (pointer.current || event.button !== 0)) return;
    if (first) { target.setPointerCapture(event.pointerId); setRequested(undefined); }
    const bounds = target.getBoundingClientRect();
    const cell = (fraction: number) => Math.max(0, Math.min(AVATAR_SIZE - 1, Math.floor(fraction * AVATAR_SIZE)));
    const point = { x: cell((event.clientX - bounds.left) / bounds.width), y: cell((event.clientY - bounds.top) / bounds.height) };
    const start = pointer.current?.point ?? point;
    pointer.current = { id: event.pointerId, point };
    const steps = Math.max(1, Math.abs(point.x - start.x), Math.abs(point.y - start.y));
    setDrawing(previous => {
      const pixels = previous.split("");
      for (let i = 0; i <= steps; i += 1) {
        const x = Math.round(start.x + (point.x - start.x) * i / steps);
        const y = Math.round(start.y + (point.y - start.y) * i / steps);
        pixels[y * AVATAR_SIZE + x] = String(ink);
      }
      return pixels.join("");
    });
  }

  return (
    <section className="mx-auto flex h-full w-full max-w-sm flex-col gap-3 overflow-y-auto p-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-black">내 캐릭터 꾸미기</h1>
        <button type="button" className="rounded-lg border border-line px-3 py-2" onClick={onClose}>닫기</button>
      </div>
      {tab !== "face" && (
        <div className="relative flex shrink-0 justify-center overflow-hidden rounded-3xl border border-indigo-400/35 bg-[radial-gradient(ellipse_at_center,#7958bb,#24235e_70%,#191934)] py-3">
          <span className="absolute bottom-[6%] h-[12%] w-[48%] rounded-[50%] border-2 border-cyan-200/70 bg-cyan-300/30 shadow-[0_5px_0_#3431a6,0_0_25px_#62efff77]" />
          <AvatarArt avatar={nextAvatar} base={base} className="size-[min(57vw,32dvh,244px)] drop-shadow-xl" />
        </div>
      )}
      <div className="grid shrink-0 grid-cols-6 gap-1 rounded-xl bg-panel p-1" role="group" aria-label="꾸미기 종류">
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map(key => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}
            className="rounded-lg py-3 text-xs font-bold aria-pressed:bg-gold aria-pressed:text-night">{tabs[key]}</button>
        ))}
      </div>
      {tab !== "face" ? (
        <div className={tab === "color" ? "grid grid-cols-3 gap-2" : "grid grid-cols-4 gap-1.5"} role="group" aria-label={tabs[tab] + " 선택"}>
          {Object.entries(choices[tab]).map(([key, label]) => {
            const preview = { ...style, [tab]: key };
            return (
              <button key={key} type="button" aria-pressed={style[tab] === key}
                onClick={() => { setBase(encodeStyle(preview)); setRequested(undefined); }}
                className="flex flex-col items-center justify-center rounded-xl border border-line bg-panel px-0.5 py-2 text-xs font-bold aria-pressed:border-gold aria-pressed:bg-gold/10 aria-pressed:text-gold">
                {tab === "color" ? <span className="mb-1 size-8 rounded-full border-2 border-white/40" style={{ background: styleColor(preview) }} />
                  : <AvatarArt base={encodeStyle(preview)} avatar={nextAvatar} className="aspect-square w-full" />}
                {label}
              </button>
            );
          })}
        </div>
      ) : <>
      <div className="flex shrink-0 items-center rounded-2xl bg-[radial-gradient(ellipse_at_left,#473593,#181731)] p-2">
        <AvatarArt avatar={nextAvatar} base={base} className="aspect-square w-[39%]" />
        <div className="relative aspect-square w-[61%] touch-none overflow-hidden rounded-xl bg-[#ffe3c4]"
          aria-label="얼굴 그리기 영역" role="img"
          style={{ backgroundImage: "linear-gradient(to right,#7536121a 1px,transparent 1px),linear-gradient(to bottom,#7536121a 1px,transparent 1px)", backgroundSize: "5% 5%" }}
          onPointerDown={event => draw(event, true)} onPointerMove={event => draw(event)}
          onLostPointerCapture={event => { if (pointer.current?.id === event.pointerId) pointer.current = null; }}>
          <FacePaint avatar={drawing} />
          {!nextAvatar && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-bold text-amber-900/60">여기에 그려요</span>}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-2" aria-label="그리기 색상" role="group">
        {AVATAR_PALETTE.map(([name, color], index) => (
          <button key={name} type="button" aria-label={name} aria-pressed={ink === index + 1}
            onClick={() => setInk(index + 1)}
            className="size-9 rounded-lg border border-white/30 aria-pressed:ring-2 aria-pressed:ring-snow aria-pressed:ring-offset-2 aria-pressed:ring-offset-night"
            style={{ background: color }} />
        ))}
        <button type="button" aria-pressed={ink === 0} onClick={() => setInk(0)}
          className="rounded-lg border border-line px-2 text-sm aria-pressed:bg-panel">지우개</button>
      </div>
      </>}
      <div className="sticky bottom-0 flex gap-2 bg-night py-1">
        {tab === "face" && <button type="button" className="rounded-lg border border-line px-3" onClick={() => { setDrawing(BLANK_AVATAR); setRequested(undefined); }}>기본 표정</button>}
        <button type="button" className="flex-1 rounded-lg bg-gold py-3 font-bold text-night disabled:opacity-50"
          disabled={!connected || (nextAvatar === avatar && base === avatarBase)}
          onClick={() => { if (onSave(nextAvatar, base)) setRequested({ face: nextAvatar, suit: base }); }}>캐릭터 저장</button>
      </div>
      <p role="status" className="min-h-5 text-center text-sm text-mist">
        {requested !== undefined && (requested.face === avatar && requested.suit === avatarBase ? "저장했어요. 모든 게임과 전광판에 반영돼요." : "저장 요청을 보냈어요.")}
      </p>
    </section>
  );
}
