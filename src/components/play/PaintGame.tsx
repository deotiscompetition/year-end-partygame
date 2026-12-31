"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { Star } from "lucide-react";
import { AvatarArt } from "@/components/AvatarArt";
import type { AvatarBase } from "@/game/avatar";
import type { GameInput, Run } from "@/game/engine";
import { PAINT_BONUS, PAINT_SIZE as N, paintBoard, paintPattern } from "@/game/paint";
import css from "./PaintGame.module.css";

type Props = {
  run: Run;
  seed: number;
  act: (input: GameInput) => Run;
  avatar: string | null;
  avatarBase: AvatarBase;
};
const colors = ["transparent", "#ff4c6d", "#d62667", "#ffe460", "#5cdd79", "#35baff", "#ffb521", "#453471"];
const pictures = ["딸기", "우주 로켓", "버섯", "하트", "왕관", "고양이", "오리", "수박"];
const col = (cell: number) => cell % N;
const row = (cell: number) => Math.floor(cell / N);

// 빠른 움직임으로 포인터 이벤트 사이에 건너뛴 칸도 직선으로 연결한다.
function stroke(from: number, to: number) {
  if (from < 0) return [to];
  const dx = col(to) - col(from), dy = row(to) - row(from);
  const steps = Math.max(Math.abs(dx), Math.abs(dy));
  return Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    return Math.round(row(from) + dy * t) * N + Math.round(col(from) + dx * t);
  });
}

function Preview({ mask }: { mask: string }) {
  return (
    <svg className={css.preview} viewBox="0 0 6 6" aria-hidden>
      {Array.from(mask, (color, cell) => (
        <rect key={cell} x={col(cell)} y={row(cell)} width="1.02" height="1.02" rx=".12" fill={colors[Number(color)]}/>
      ))}
    </svg>
  );
}

function Painter({ cell, color, avatar, avatarBase }: Pick<Props, "avatar" | "avatarBase"> & {cell: number; color: string}) {
  return (
    <div className={css.painter} aria-hidden style={{transform:`translate(${col(cell)*100}%,${row(cell)*100}%)`}}>
      <AvatarArt className={css.actor} base={avatarBase} avatar={avatar} motion="idle" />
      <svg className={css.roller} viewBox="0 0 100 72">
        <path d="M66 10L59 31H91Q96 31 96 37V52H86" fill="none" stroke="#183361" strokeWidth="9" strokeLinejoin="round"/>
        <path d="M66 10L59 31H91Q96 31 96 37V52H86" fill="none" stroke="#e7fbff" strokeWidth="4"/>
        <path d="M60 22L68 7" stroke="#173259" strokeLinecap="round" strokeWidth="15"/>
        <path d="M60 22L68 7" stroke="#ffbb25" strokeLinecap="round" strokeWidth="9"/>
        <rect x="4" y="37" width="82" height="31" rx="10" fill={color} stroke="#152f55" strokeWidth="4"/>
        <rect x="8" y="40" width="73" height="13" rx="6" fill="#ffffff60"/>
        <path d="M16 45H49" stroke="white" strokeWidth="4" strokeLinecap="round" />
        <ellipse cx="79" cy="53" rx="6" ry="13" fill="#0003"/>
      </svg>
    </div>
  );
}

function PaintPot() {
  return (
    <svg viewBox="0 0 122 110" className={css.pot} aria-hidden>
      <ellipse cx="60" cy="97" rx="46" ry="9" fill="#05276b52"/>
      <path d="M24 29C28 9 52 13 61 23S88 4 95 18L95 38H24Z" fill="#ff7992"/>
      <path d="M18 34L26 87Q57 106 90 87L99 34Z" stroke="#17396b" strokeWidth="5" fill="#ffb528"/>
      <path d="M23 56L27 84Q52 96 72 90L75 51Z" fill="#ffda49"/>
      <ellipse cx="58" cy="34" rx="42" ry="13" stroke="#17396b" strokeWidth="5" fill="#efffff"/>
      <ellipse cx="58" cy="35" rx="36" ry="8" fill="#fd426a"/>
      <path d="M28 35Q38 44 53 40T84 37V60C84 69 72 69 72 60V51Q67 44 63 51V71C63 80 50 80 50 71V53Q46 47 41 52C35 61 28 55 28 48Z" fill="#fd426a"/>
      <path d="M24 55C30 108 112 76 100 48" stroke="#183765" fill="none" strokeWidth="5"/>
      <path d="M46 83Q55 86 71 82" stroke="#275298" fill="none" strokeWidth="10" strokeLinecap="round"/>
      <path d="M33 33Q48 29 58 30M55 53V65" stroke="#ffb6c5" fill="none" strokeWidth="4" strokeLinecap="round"/>
      <circle cx="24" cy="56" r="6" fill="#efffff" stroke="#17396b" strokeWidth="3"/>
      <path d="M18 22Q-4 17 9 8Q15 6 18 22M72 16Q71 0 80 4Q88 8 72 16" fill="#ff4d79"/>
      <circle cx="109" cy="23" r="5" fill="#ff4d79"/>
    </svg>
  );
}

export function PaintGame({ run, seed, act, avatar, avatarBase }: Props) {
  const { round, id, mask } = paintPattern(run, seed);
  const board = paintBoard(run, seed);
  const total = board.filter(n => n >= 0).length;
  const filled = board.filter(n => n > 0).length;
  const [cursor, setCursor] = useState(() => board.indexOf(0));
  const grid = useRef<HTMLDivElement>(null);
  const drag = useRef<{pointer: number; last: number} | null>(null);
  const latest = useRef(run);
  const space = useRef(false);
  useLayoutEffect(() => { latest.current = run; }, [run]);
  useLayoutEffect(() => {
    function cancel() {
      drag.current = null;
      space.current = false;
    }
    window.addEventListener("blur", cancel);
    return () => window.removeEventListener("blur", cancel);
  }, []);
  useLayoutEffect(() => {
    const board = grid.current;
    if (board && (document.activeElement === document.body || board.contains(document.activeElement))) {
      board.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus({ preventScroll: true });
    }
  }, [cursor, round]);

  function paint(path: number[]) {
    if (!path.length) return;
    const snapshot = paintBoard(latest.current, seed);
    let segment: number[] = [];
    function commit() {
      if (!segment.length) return false;
      const before = latest.current;
      const next = act({type:"field", index:before.index, action:0, cells:segment});
      latest.current = next;
      if (next !== before) setCursor(segment[segment.length - 1]);
      segment = [];
      if ((next.field?.[0] ?? 0) === (before.field?.[0] ?? 0)) return false;
      // 남은 포인터 이동이 다음 그림에 섞이지 않게 새 터치부터 받는다.
      drag.current = null;
      space.current = false;
      setCursor(paintBoard(next,seed).indexOf(0));
      return true;
    }
    for (const cell of path) {
      if (snapshot[cell] === 0) segment.push(cell);
      else if (commit()) return;
    }
    commit();
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const state = drag.current;
    if (!state || event.pointerId !== state.pointer) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.floor((event.clientX - rect.left) * N / rect.width);
    const y = Math.floor((event.clientY - rect.top) * N / rect.height);
    if (x < 0 || x >= N || y < 0 || y >= N) {
      state.last = -1;
      return;
    }
    const to = y*N + x;
    if (state.last === to) return;
    const cells = stroke(state.last,to);
    state.last = to;
    paint(cells);
  }
  function release(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer === event.pointerId) drag.current = null;
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    const target = event.target;
    if (!(target instanceof HTMLButtonElement)) return;
    const cell = Number(target.dataset.cell);
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) {
        space.current = event.key === " ";
        paint([cell]);
      }
      return;
    }
    if (!event.key.startsWith("Arrow")) return;
    event.preventDefault();
    const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
    const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
    const x = col(cell)+dx, y = row(cell)+dy;
    if (x < 0 || x >= N || y < 0 || y >= N) return;
    const next = y*N+x;
    setCursor(next);
    if (space.current) paint([next]);
  }

  return (
    <section className={css.studio} aria-label="페인트 칠하기">
      <header className={css.meter}>
        <strong className={css.score}><Star aria-hidden fill="#ffda4e" />{run.value}<small>점</small></strong>
        <div className={css.project}>
          <Preview mask={mask}/>
          <div className={css.status}>
            <p><b>{round+1}판 · {pictures[id]}</b><span>{filled}/{total}</span></p>
            <div className={css.gauge}><i style={{width:`${filled/total*100}%`}}/></div>
          </div>
        </div>
      </header>
      <div className={css.stage}>
        <div className={css.frame}>
          <div ref={grid} className={css.board} role="group" aria-label="6행 6열. 방향키로 이동하고 스페이스나 엔터로 칠하기"
            onPointerDown={event=>{
              if (drag.current || event.button !== 0) return;
              event.preventDefault();
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {pointer:event.pointerId,last:-1};
              move(event);
            }}
            onPointerMove={move} onPointerUp={event=>{move(event);release(event);}}
            onPointerCancel={release} onLostPointerCapture={release}
            onKeyDown={key} onKeyUp={event=>{if (event.key === " ") space.current = false;}}
            onBlur={event=>{if (!event.currentTarget.contains(event.relatedTarget)) space.current = false;}}>
            {board.map((value,cell)=>(
              <button type="button" className={css.tile} key={cell} data-cell={cell} tabIndex={cursor===cell ? 0 : -1}
                aria-disabled={value!==0} data-state={value < 0 ? "blocked" : value ? "painted" : "blank"}
                aria-label={`${row(cell)+1}행 ${col(cell)+1}열 ${value<0 ? "장애물" : value ? "칠한 칸" : "빈 칸"}`}
                onClick={event=>{if (event.detail===0) paint([cell]);}}>
                {value>0 && <span className={css.ink} style={{"--ink":colors[value]} as CSSProperties}><i/></span>}
              </button>
            ))}
            <Painter cell={cursor} avatar={avatar} avatarBase={avatarBase} color={colors[Number(mask[cursor])] || colors[1]}/>
          </div>
          {round>0 && <div key={round} className={css.bonus} role="status">완성! +{PAINT_BONUS}점</div>}
        </div>
      </div>
      <div className={css.hint}>
        <PaintPot/>
        <div>
          <b>흰 칸을 쓱쓱 칠해요!</b>
          <p>한 칸 +1점 · 완성 <strong>+{PAINT_BONUS}점</strong></p>
          <small>드래그 또는 탭 · 방향키 + Space</small>
        </div>
      </div>
    </section>
  );
}
