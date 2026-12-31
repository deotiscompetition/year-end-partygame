"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { AvatarArt } from "@/components/AvatarArt";
import type { AvatarBase } from "@/game/avatar";
import type { GameInput, Run } from "@/game/engine";
import { pipeBoard, pipeFlow, turnPipe } from "@/game/pipes";
import css from "./PipesGame.module.css";

type Props = {
  run: Run;
  seed: number;
  act: (input: GameInput) => Run;
  avatar: string | null;
  avatarBase: AvatarBase;
};

const ports = [1, 2, 4, 8];
const ends: Record<number, string> = { 1: "50 0", 2: "100 50", 4: "50 100", 8: "0 50" };
const labels: Record<number, string> = { 1: "위", 2: "오른쪽", 4: "아래", 8: "왼쪽" };

function Meadow() {
  const hill = useId();
  return <svg className={css.scenery} viewBox="0 0 750 680" preserveAspectRatio="none" aria-hidden>
    <defs>
      <linearGradient id={hill} x2="0" y2="1">
        <stop stopColor="#bbed65"/><stop offset=".32" stopColor="#62c364"/><stop offset="1" stopColor="#0a866a"/>
      </linearGradient>
    </defs>
    <g fill="#fff" opacity=".86">
      <path d="M-15 102 Q30 20 96 69 C108 30 160 34 170 88 Q206 75 248 113 H-15Z"/>
      <path d="M485 165 Q518 108 554 134 C580 76 645 94 651 132 Q704 119 728 165Z"/>
    </g>
    <path d="M0 258Q113 28 316 274Q562 80 750 198V600H0Z" fill="#75c489"/>
    <path d="M0 326Q155 140 368 315Q578 386 750 220V680H0Z" fill={`url(#${hill})`}/>
    <path d="M0 420 Q135 451 255 620M750 365Q520 465 495 680" stroke="#e0ff7e" opacity=".3" strokeWidth="40" fill="none" />
    <path d="M0 670Q120 533 356 605Q612 672 750 567V690H0Z" fill="#08665b" opacity=".5" />
  </svg>;
}

function Flower({ className }: { className: string }) {
  return <svg viewBox="0 0 80 94" className={className} aria-hidden>
    <path d="M40 84V40M40 81Q20 79 12 57Q33 57 40 81Q48 54 70 55Q65 78 40 81" stroke="#215c3a" strokeWidth="6" fill="#adf43b" />
    <g stroke="#b84263" strokeWidth="3">
      {[0, 60, 120, 180, 240, 300].map(a => <ellipse key={a} transform={`rotate(${a} 40 39)`} cx="40" cy="19" rx="13" ry="16" fill="#ff89af"/>)}
      <circle cx="40" cy="39" r="16" fill="#ffd344"/>
    </g>
    <ellipse cx="35" cy="33" rx="6" ry="3.7" fill="#fffcad"/>
  </svg>;
}

function Segment({ mask, inlet }: { mask: number; inlet: number }) {
  const from = inlet || (mask & -mask);
  const line = `M${ends[from]} Q50 50 ${ends[mask ^ from]}`;
  return <svg aria-hidden viewBox="0 0 100 100" fill="none" data-wet={!!inlet}>
    <path d={line} stroke="#102e39" strokeWidth="46"/>
    <path d={line} stroke={inlet ? "#63e2ff" : "#ffc879"} strokeWidth="38"/>
    <path d={line} stroke={inlet ? "#047acc" : "#a05a33"} strokeWidth="27"/>
    <path d={line} stroke={inlet ? "#16dbff" : "#e29a50"} strokeWidth="19"/>
    <path d={line} stroke={inlet ? "white" : "#ffe1a2"} strokeWidth="5" transform="translate(-3 -3)" opacity=".78"/>
    {inlet > 0 && <path d={line} stroke="#f0ffff" strokeWidth="7" strokeLinecap="round" strokeDasharray="12 26" className={css.flow}/>}
    {ports.map((port, index) => mask & port ? <g key={port} transform={`rotate(${index * 90} 50 50)`}>
      <rect x="25" y="2" width="50" height="11" rx="3" fill={inlet ? "#37b3ed" : "#df9448"} stroke="#102e39" strokeWidth="3"/>
      <path d="M29 6H40 M58 6H70" stroke="#fff4be" strokeWidth="3"/>
    </g> : null)}
  </svg>;
}

export function PipesGame({ run, seed, act, avatar, avatarBase }: Props) {
  const [bloom, setBloom] = useState<number[] | null>(null);
  const helper = useRef<HTMLDivElement>(null);
  const board = bloom ?? run.field ?? pipeBoard(seed, run.value);
  const size = Math.sqrt(board.length);
  const { inlets } = pipeFlow(board);

  useEffect(() => {
    if (!bloom) return;
    const timer = window.setTimeout(() => setBloom(null), 450);
    return () => window.clearTimeout(timer);
  }, [bloom]);

  function play(cell: number, button: HTMLButtonElement) {
    if (bloom) return;
    const next = act({ type: "field", cells: [cell], action: 0, index: run.index });
    if (next.index === run.index) return;
    if (next.value > run.value) setBloom(turnPipe(board, cell));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    button.firstElementChild?.animate([{ transform: "rotate(-90deg)" }, { transform: "rotate(0)" }], { duration: 145, easing: "ease-out" });
    helper.current?.animate([{ transform: "rotate(0)" }, { transform: "rotate(10deg) translateY(-6%)" }, { transform: "rotate(0)" }], { duration: 280 });
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, cell: number) {
    const delta: Record<string, number> = { ArrowUp: -size, ArrowDown: size, ArrowLeft: -1, ArrowRight: 1 };
    if (!(event.key in delta)) return;
    event.preventDefault();
    const to = cell + delta[event.key];
    if (Math.abs(cell % size - to % size) > 1) return;
    const target = event.currentTarget.parentElement?.children[to] as HTMLButtonElement | undefined;
    target?.focus();
  }

  return <div className={css.garden} data-bloom={!!bloom}>
    <Meadow/>
    <div className={css.team}>
      <div className={css.helper} ref={helper}>
        <AvatarArt avatar={avatar} base={avatarBase} className={css.hero} motion={bloom ? "cheer" : "idle"}/>
        <svg viewBox="0 0 108 78" aria-hidden className={css.can}>
          <path d="M28 26C-1 3 -4 68 29 54M27 28V16C27 -2 64 -2 64 17V25" stroke="#1f635c" strokeWidth="8" fill="none"/>
          <path d="M51 41L96 20L98 28L56 65Z" fill="#4bd696" stroke="#175c57" strokeWidth="4"/>
          <path d="M100 13L85 26L92 36L106 31Z" fill="#ffe163" stroke="#886030" strokeWidth="3"/>
          <rect x="17" y="19" width="49" height="51" rx="11" fill="#3cc695" stroke="#164946" strokeWidth="4"/>
          <path d="M23 27H57M28 40V55" stroke="#a3ffc3" strokeWidth="6" strokeLinecap="round"/>
        </svg>
      </div>
      <div className={css.sign}>
        <span>꽃밭 {run.value + (bloom ? 0 : 1)}</span>
        <b aria-live="polite">{run.value}점</b>
        {bloom && <em>+1</em>}
      </div>
    </div>
    <div className={css.frame}>
      <div className={css.source} aria-hidden>
        <svg viewBox="0 0 60 72"><path d="M30 3C26 18 6 30 6 46a24 24 0 0 0 48 0C54 29 35 18 30 3Z" fill="#23d5ff" stroke="#053665" strokeWidth="4"/><path d="M17 47Q17 39 25 32" fill="none" stroke="white" strokeWidth="7" strokeLinecap="round"/></svg>
      </div>
      <Flower className={css.target}/>
      <div className={css.board} role="group" aria-label="왼쪽 위 샘에서 오른쪽 아래 꽃밭까지" style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {board.map((mask, i) => (
          <button type="button" key={i} aria-disabled={!!bloom}
            aria-label={`${1 + Math.floor(i / size)}행 ${1 + i % size}열, ${ports.filter(p => mask & p).map(p => labels[p]).join("·")}${inlets[i] ? ", 물 흐름" : ""}, 시계 방향 회전`}
            onKeyDown={e => move(e, i)} onClick={e => play(i, e.currentTarget)}>
            <Segment mask={mask} inlet={inlets[i]}/>
          </button>
        ))}
      </div>
    </div>
    <p className={css.hint}>{bloom ? "꽃이 피었어요!" : "파이프를 눌러 샘과 꽃밭을 이어요"}</p>
  </div>;
}
