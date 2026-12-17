"use client";

import { useRef, useState, type PointerEvent } from "react";
import { AvatarArt, FacePaint } from "@/components/AvatarArt";
import { AVATAR_PALETTE, AVATAR_SIZE, BLANK_AVATAR, OUTFITS, outfitKey, type Outfit, type AvatarBase } from "@/game/avatar";

type Point = { x: number; y: number };

export function AvatarEditor({ avatar, avatarBase, connected, onSave, onClose }: {
  avatar: string | null; avatarBase: AvatarBase; connected: boolean; onSave: (drawing: string | null, base: AvatarBase) => boolean; onClose: () => void;
}) {
  const [drawing, setDrawing] = useState(avatar ?? BLANK_AVATAR);
  const [base, setBase] = useState<AvatarBase>(avatarBase);
  const [ink, setInk] = useState(8);
  const pointer = useRef<{ id: number; point: Point } | null>(null);
  const [requested, setRequested] = useState<{ face: string | null; suit: AvatarBase }>();
  const nextAvatar = drawing === BLANK_AVATAR ? null : drawing;

  function draw(event: PointerEvent<HTMLDivElement>, first = false) {
    const target = event.currentTarget;
    if (!first && pointer.current?.id !== event.pointerId) return;
    if (first && (pointer.current || event.button !== 0)) return;
    if (first) target.setPointerCapture(event.pointerId);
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
      <h2 className="font-bold text-cyan-200">01　옷 선택하기</h2>
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="옷 선택하기">
        {(Object.keys(OUTFITS) as Outfit[]).map(key => (
          <button key={key} type="button" aria-pressed={outfitKey(base) === key}
            onClick={() => setBase(key)}
            className="rounded-xl border border-line bg-panel pb-2 text-xs font-bold aria-pressed:border-gold aria-pressed:bg-gold/10 aria-pressed:text-gold">
            <AvatarArt base={key} avatar={nextAvatar} className="aspect-square w-full" />
            {OUTFITS[key].name}
          </button>
        ))}
      </div>
      <h2 className="font-bold text-cyan-200">02　얼굴 그리기</h2>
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
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <button type="button" className="rounded-lg border border-line px-3" onClick={() => setDrawing(BLANK_AVATAR)}>기본 표정</button>
        <button type="button" className="rounded-lg bg-gold py-2 font-bold text-night disabled:opacity-50"
          disabled={!connected || (nextAvatar === avatar && base === avatarBase)}
          onClick={() => { if (onSave(nextAvatar, base)) setRequested({ face: nextAvatar, suit: base }); }}>캐릭터 저장</button>
      </div>
      <p role="status" className="min-h-5 text-center text-sm text-mist">
        {requested !== undefined && (requested.face === avatar && requested.suit === avatarBase ? "저장했어요. 전광판과 술래잡기에 반영돼요." : "저장 요청을 보냈어요.")}
      </p>
    </section>
  );
}
