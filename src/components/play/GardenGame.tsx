"use client";

import { memo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { AvatarArt } from "@/components/AvatarArt";
import type { AvatarBase } from "@/game/avatar";
import type { Run, GameInput } from "@/game/engine";
import { gardenBoard, GARDEN_COLUMNS } from "@/game/garden";
import css from "./GardenGame.module.css";

type Props = {
  run: Run; seed: number; act: (input: GameInput) => Run;
  avatar: string | null; avatarBase: AvatarBase;
};
type Board = ReturnType<typeof gardenBoard>;
type Reaction = { cell: number; index: number; points: number; clear: boolean; miss: boolean; planting: boolean };
const labels = { weed: "잡초", flower: "꽃", soil: "빈 땅" };

const Countryside = memo(function Countryside() {
  return <svg aria-hidden className={css.scenery} viewBox="0 0 400 170" preserveAspectRatio="none">
    <g fill="#fffef2" opacity=".95" className={css.clouds}>
      <path d="M15 63q-16-2-9-14 5-8 17-6 7-23 29-18 13 2 19 17 12-6 20 6 7 14-10 15Z"/>
      <path d="M217 48q-11-10 7-15 10-25 28-3 14-5 19 10 1 9-10 8Z"/>
    </g>
    <circle cx="312" cy="57" r="35" fill="#fff5ab" opacity=".52"/>
    <circle cx="312" cy="57" r="26" fill="#ffdf68" stroke="#fffbce" strokeWidth="4"/>
    <path d="M0 90Q56 57 142 103T320 87T410 83V170H0Z" fill="#71c9a1"/>
    <path d="M0 88Q76 65 183 122Q250 60 400 106V170H0Z" fill="#a8e16b"/>
    <path d="M0 126Q84 103 163 126Q249 135 400 101V170H0Z" fill="#75c756"/>
    <g stroke="#804833" strokeWidth="2.8" strokeLinejoin="round">
      <path d="M38 110L46 68H69L77 110Z" fill="#fff3c9"/>
      <path d="M37 75L58 51L79 75Z" fill="#f96e57"/>
      <path d="M52 110V98a6 6 0 0 1 12 0v12" fill="#aa7347"/>
      <g className={css.rotor}>
        {[0,90,180,270].map(a=><path key={a} transform={`rotate(${a} 58 77)`} d="M58 77V42h10v22l-10 6" fill="#fff8dc" strokeWidth="2"/>)}
        <circle cx="58" cy="77" r="5" fill="#ffc556"/>
      </g>
    </g>
    <path d="M0 133H400" stroke="#bc8662" strokeWidth="10"/>
    <path d="M0 131H400" stroke="#fff0be" strokeWidth="7"/>
    {Array.from({length:14},(_,i)=><g key={i} transform={`translate(${i*31-5} 116)`}>
      <path d="M0 38V2L6-4L12 2V38" fill="#fff3c8" stroke="#ce9364" strokeWidth="2"/>
      <circle cx="6" cy="16" r="1.8" fill="#b17c52"/>
    </g>)}
    <path d="M0 152Q11 132 33 148Q49 129 75 148Q126 141 187 152T300 147Q317 129 350 146Q373 122 400 140V170H0Z" fill="#4ba653"/>
    {[[23,151],[42,145],[333,150],[374,142],[386,151]].map(([x,y])=><circle key={x} cx={x} cy={y} r="4" fill="#ffdf57" stroke="#fff9d5" strokeWidth="3"/>)}
  </svg>;
});

const Plant = memo(function Plant({ kind, variant }: { kind: "weed" | "flower"; variant: number }) {
  const petals = ["#ff82a4","#fff7e1","#d5a1ff","#ff995f"];
  return <svg aria-hidden viewBox="0 0 100 100" className={css.plant}>
    {kind === "flower" ? <>
      <g stroke="#245139" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M50 91Q43 68 51 49" strokeWidth="8" fill="none"/>
        <path d="M49 88Q25 90 16 65Q43 63 49 88ZM51 86Q52 62 83 61Q76 87 51 86Z" fill="#75c84e"/>
      </g>
      <g transform={`rotate(${variant*13} 50 39)`}>
        {[0,60,120,180,240,300].map(a=><ellipse key={a} cx="50" cy="20" rx="13.8" ry="17"
          transform={`rotate(${a} 50 39)`} fill={petals[variant]} stroke="#773946" strokeWidth="3.3"/>)}
      </g>
      <circle cx="50" cy="39" r="19" fill="#ffcb38" stroke="#753944" strokeWidth="3.5"/>
      <path d="M39 31Q43 26 51 26" fill="none" stroke="#fff5a5" strokeLinecap="round" strokeWidth="4"/>
      <g fill="#592733"><ellipse cx="43" cy="39" rx="2.3" ry="3.6"/><ellipse cx="57" cy="39" rx="2.3" ry="3.6"/></g>
      <path d="M46 46q4 5 8 0" fill="none" stroke="#592733" strokeWidth="2.5" strokeLinecap="round"/>
    </> : <g transform={`rotate(${[-6,5,-2,3][variant]} 50 90)`} strokeLinejoin="round">
      <path d="M49 92Q15 87 5 44Q25 43 37 55Q23 24 48 5Q67 17 60 51Q75 29 95 34Q88 81 49 92Z" fill="#40b657" stroke="#1d4935" strokeWidth="5"/>
      <path d="M48 70Q30 31 48 9Q66 26 48 70M54 76Q67 41 91 37Q82 62 54 76M13 49Q36 54 43 78Z" fill="#b7ee42"/>
      <path d="M48 47Q39 26 48 19M71 54L82 44" stroke="#ebff9e" strokeLinecap="round" strokeWidth="5" fill="none"/>
      <path d="M51 94Q21 94 16 67Q36 62 49 73Q63 58 84 64Q78 92 51 94Z" fill="#72d747" stroke="#1d4935" strokeWidth="4"/>
      <path d="M33 77l1 4m31-4-1 4" stroke="#193634" strokeWidth="5.5" strokeLinecap="round"/>
      <path d="M45 83q5 5 10-1" fill="none" stroke="#193634" strokeWidth="3" strokeLinecap="round"/>
    </g>}
  </svg>;
});

function Tool({ planting }: { planting: boolean }) {
  return <svg className={css.tool} aria-hidden viewBox="0 0 64 64" stroke="#603a32" strokeWidth="4" strokeLinejoin="round">
    {planting ? <>
      <circle cx="45" cy="30" r="14" strokeWidth="6" fill="none"/>
      <path d="M22 35L7 22L3 29L24 51H48V18H20Z" fill="#43c8df"/>
      <path d="M29 28H38" stroke="#bff7ff" strokeLinecap="round"/>
      <path d="M3 20L13 14L15 28L4 34Z" fill="#ffd74d"/>
    </> : <g transform="rotate(32 32 32)">
      <path d="M28 43V15H36V43Z" fill="#ffc76a"/>
      <path d="M21 7H43V12Q32 29 21 12Z" fill="#fb7950"/>
      <path d="M19 36H45Q46 53 32 61Q18 54 19 36Z" fill="#92c7d4"/>
      <path d="M32 41V51" stroke="#e8ffff" strokeLinecap="round"/>
    </g>}
  </svg>;
}

export function GardenGame({ run, seed, act, avatar, avatarBase }: Props) {
  const board = gardenBoard(run, seed);
  const planting = board.action === 1;
  const [hit, setHit] = useState<Reaction>();
  const stroke = useRef<{ pointer: number; stage: number; last: number; current: Run } | null>(null);
  const task = planting ? "빈 땅에 심기" : "잡초 뽑기";
  const column = hit ? hit.cell % GARDEN_COLUMNS : 1.5;
  const combo = board.streak % 3;

  function work(current: Run, g: Board, cell: number) {
    if (g.touched & (1 << cell)) return current;
    const miss = g.cells[cell] === "flower";
    if (!miss && !g.targets.includes(cell)) return current;
    const next = act({ type: "field", index: current.index, cells: [cell], action: g.action });
    if (next.index === current.index + 1) {
      setHit({ cell, index: next.index, points: next.value - current.value,
        clear: next.field?.[0] !== g.stage, miss, planting: g.action === 1 });
    }
    return next;
  }

  function drag(e: PointerEvent<HTMLDivElement>) {
    const path = stroke.current;
    if (!path || e.pointerId !== path.pointer || (path.current.field?.[0] ?? 0) !== path.stage) return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>("button[data-cell]");
    if (!target || !e.currentTarget.contains(target)) return;
    const cell = Number(target.dataset.cell);
    if (cell === path.last) return;
    path.last = cell;
    path.current = work(path.current, gardenBoard(path.current, seed), cell);
  }

  function moveFocus(e: KeyboardEvent<HTMLButtonElement>, cell: number) {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -GARDEN_COLUMNS, ArrowDown: GARDEN_COLUMNS };
    if (!Object.hasOwn(delta, e.key)) return;
    e.preventDefault();
    const next = cell + delta[e.key as keyof typeof delta];
    e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-cell="${next}"]`)?.focus();
  }

  return <div className={css.garden} data-planting={planting}>
    <section className={css.sky} aria-label="나의 텃밭">
      <Countryside/>
      <div className={css.status}>
        <span className={css.stage}>{board.stage + 1}번째 밭</span>
        <strong className={css.score}><span aria-hidden>★</span> {run.value}점</strong>
      </div>
      <div className={css.farmer} style={{ "--column": column - 1.5 } as CSSProperties}>
        <div key={hit?.index} className={hit ? hit.miss ? css.oops : css.dig : undefined}>
          <AvatarArt avatar={avatar} base={avatarBase} className={css.avatar} motion={hit?.clear ? "cheer" : "idle"}/>
          <Tool planting={planting}/>
        </div>
      </div>
      {!run.index && <span className={css.tip}>쓱 밀어도 돼요!</span>}
    </section>
    <div className={css.task} key={board.stage} role="status">
      <span aria-hidden>{planting ? "↓" : "↑"}</span>
      <strong>{task}</strong>
      <b>{board.total - board.targets.length} / {board.total}</b>
    </div>
    <div className={css.bed} role="group" aria-label={task}
      onPointerMove={drag} onLostPointerCapture={e => {
        if (stroke.current?.pointer === e.pointerId) stroke.current = null;
      }}>
      {board.cells.map((kind, cell) => {
        const target = board.targets.includes(cell);
        const touched = !!(board.touched & (1 << cell));
        const variant = (cell * 7 + board.stage + (seed >>> (cell * 2))) % 4;
        const active = target || (kind === "flower" && !touched);
        return <button key={cell} type="button" data-cell={cell} data-kind={kind}
          data-target={target} data-touched={touched} aria-disabled={!active}
          aria-label={`${cell+1}번 ${labels[kind]}${touched ? " 처리됨" : target ? " "+task : kind === "flower" ? " 주의" : ""}`}
          onKeyDown={e => moveFocus(e, cell)}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            stroke.current = { pointer: e.pointerId, stage: board.stage, last: cell, current: work(run, board, cell) };
          }}
          onClick={e => { if (e.detail === 0) work(run, board, cell); }}>
          <span className={css.earth} aria-hidden>{kind === "soil" && target && <b>+</b>}</span>
          {kind !== "soil" && <span key={board.stage} className={css.stem}><Plant kind={kind} variant={variant}/></span>}
          {touched && <span className={css.done} aria-hidden>{kind === "flower" ? "!" : "✓"}</span>}
          {hit?.cell === cell && <span className={css.effect} key={hit.index} data-miss={hit.miss} aria-hidden>
            {!hit.miss && !hit.planting && <Plant kind="weed" variant={variant}/>}
            <b>{hit.miss ? (hit.points ? "−5" : "앗!") : `+${hit.points}`}</b>
          </span>}
        </button>;
      })}
    </div>
    <div className={css.footer}>
      <span className={css.caution}><span aria-hidden>✿</span> 꽃은 피하세요
        {hit && <span key={hit.index} className={css.bonus} role="status">
          {hit.clear ? "한 밭 완성!" : hit.miss ? "꽃을 지켜요!" : combo === 0 ? "3연속 보너스!" : ""}
        </span>}
      </span>
      <span className={css.combo} aria-label={`${board.streak}개 연속 성공, 세 개마다 5점 추가`}>
        {board.streak} 연속
        <span aria-hidden>{[0,1,2].map(i=><i key={i} data-on={i < combo || (combo === 0 && board.streak > 0)}/>)}</span>
      </span>
    </div>
  </div>;
}
