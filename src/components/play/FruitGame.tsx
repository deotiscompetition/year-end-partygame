"use client";

import { useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { ShoppingBasket, Undo2 } from "lucide-react";
import type { AvatarBase } from "@/game/avatar";
import type { GameInput, Run } from "@/game/engine";
import { canJoinFruit, findFruitPath, fruitBoard, fruitScore, FRUIT_SIDE as side } from "@/game/fruit";
import { AvatarArt } from "../AvatarArt";
import css from "./FruitGame.module.css";

type Props = {
  run: Run;
  seed: number;
  act: (input: GameInput) => Run;
  avatar: string | null;
  avatarBase: AvatarBase;
};

const fruits = ["딸기", "귤", "포도", "배", "수박"];
const skins = [
  ["#ffb3a0","#ff445a","#bd0a48"], ["#fff099","#ffa720","#ed5310"],
  ["#e8c5ff","#9963f5","#4e1aab"], ["#fffca0","#a6db2b","#219257"],
  ["#ffbaa4","#ff5a72","#e8154b"], ["#d7ff84","#51c94e","#087744"],
];

// 다섯 과일의 원본을 한 번 정의하고 보드와 수확 연출에 같이 쓴다.
function FruitArt({ id }: { id: string }) {
  const paint = (n: number) => "url(#" + id + "-paint" + n + ")";
  const leaf = <path d="M32 18Q29 3 50 4Q50 19 32 18" fill={paint(5)} stroke="#146436" strokeWidth="1.6"/>;
  return (
    <svg width="0" height="0" aria-hidden className={css.defs}>
      <defs>
        {skins.map(([a,b,c],i) => <radialGradient id={id+"-paint"+i} key={i} cx=".32" cy=".2" r=".86">
          <stop stopColor={a}/><stop offset=".55" stopColor={b}/><stop offset="1" stopColor={c}/>
        </radialGradient>)}
        <symbol id={id+"-0"} viewBox="0 0 64 64">
          <path d="M32 59C18 56 1 29 13 18Q21 11 32 16Q46 11 52 18C64 29 45 57 32 59Z" fill={paint(0)} stroke="#ab1640" strokeWidth="2"/>
          <path d="M32 15Q23 4 13 10L23 17L17 22L29 20L32 28L38 19L47 22L42 16L52 10Q40 6 36 13L38 4L32 4Z" fill={paint(5)} stroke="#286725" strokeWidth="1.6" strokeLinejoin="round"/>
          {[[17,29],[27,33],[39,29],[48,28],[24,42],[34,42],[43,39],[33,51]].map(([x,y]) =>
            <ellipse key={x} cx={x} cy={y} rx="1.7" ry="2.6" fill="#fff4a2"/>)}
          <path d="M17 24L21 21" stroke="#fff9" strokeWidth="4" strokeLinecap="round"/>
        </symbol>
        <symbol id={id+"-1"} viewBox="0 0 64 64">
          <ellipse cx="32" cy="36" rx="26" ry="23" fill={paint(1)} stroke="#c85b13" strokeWidth="2"/>
          <path d="M13 32Q15 24 22 22" fill="none" stroke="#fff8bf" strokeWidth="5" strokeLinecap="round"/>
          <path d="M33 17Q30 7 24 6" fill="none" stroke="#704220" strokeWidth="4" strokeLinecap="round"/>
          {leaf}
          <path d="M46 40h1m-6 6h1m-6 4h1" stroke="#ffda66" strokeWidth="3" strokeLinecap="round"/>
        </symbol>
        <symbol id={id+"-2"} viewBox="0 0 64 64">
          <path d="M32 21Q39 6 28 5" fill="none" stroke="#6e4025" strokeWidth="4" strokeLinecap="round"/>
          {leaf}
          {[[32,51],[23,39],[41,39],[16,26],[48,26],[32,22],[32,34]].map(([x,y]) =>
            <g key={y+"-"+x}><circle cx={x} cy={y} r="10" fill={paint(2)} stroke="#5115a0" strokeWidth="1.7"/>
              <ellipse cx={x-3} cy={y-4} rx="3.3" ry="2.2" fill="#fff9"/></g>)}
        </symbol>
        <symbol id={id+"-3"} viewBox="0 0 64 64">
          <path d="M32 20Q32 7 25 5" fill="none" stroke="#754120" strokeWidth="4" strokeLinecap="round"/>
          {leaf}
          <path d="M32 14C22 14 23 25 17 31C-7 58 42 69 51 50C58 33 46 35 43 23Q41 14 32 14Z" fill={paint(3)} stroke="#337a2b" strokeWidth="2"/>
          <path d="M17 43Q18 38 22 35M27 26L28 23" stroke="#fffeb1" strokeWidth="5" strokeLinecap="round"/>
        </symbol>
        <symbol id={id+"-4"} viewBox="0 0 64 64">
          <path d="M32 6L3 46Q32 70 61 46Z" fill={paint(5)} stroke="#126231" strokeWidth="2" strokeLinejoin="round"/>
          <path d="M32 6L7 41Q32 60 57 41Z" fill="#fdf6a4"/>
          <path d="M32 6L10 37Q32 55 54 37Z" fill={paint(4)}/>
          <path d="M32 19q-5 8 0 8q5 0 0-8M22 31q-5 8 0 8q5 0 0-8M41 31q-5 8 0 8q5 0 0-8" fill="#542031"/>
        </symbol>
      </defs>
    </svg>
  );
}

type Gesture = { id: number; last: number; moved: boolean; start: number[] };
type Prize = { index: number; score: number; fruit: number; dx: number; dy: number };

export function FruitGame({ seed, run, act, avatar, avatarBase }: Props) {
  const id = useId();
  const board = useMemo(() => fruitBoard(seed, run.index), [seed, run.index]);
  const hint = useMemo(() => findFruitPath(board), [board]);
  const grid = useRef<HTMLDivElement>(null);
  const basket = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const latest = useRef<number[]>([]);
  const [path, setPath] = useState<number[]>([]);
  const [cursor, setCursor] = useState(0);
  const [prize, setPrize] = useState<Prize>();
  const score = fruitScore(path.length);

  function select(cells: number[]) {
    latest.current = cells;
    setPath(cells);
  }
  function extend(cell: number, tap: boolean) {
    const chain = latest.current;
    const tail = chain.at(-1);
    if (tail === cell) return;
    if (chain.at(-2) === cell) return select(chain.slice(0,-1));
    if (tail === undefined) return select([cell]);
    if (canJoinFruit(board, tail, cell) && !chain.includes(cell)) return select([...chain,cell]);
    if (tap) select([cell]);
  }
  function harvest() {
    const cells = latest.current;
    if (cells.length < 3) return;
    const next = act({ type:"field", index:run.index, action:0, cells });
    if (next.index !== run.index + 1) return;
    const from = grid.current?.children[cells[cells.length-1]].getBoundingClientRect();
    const to = basket.current?.getBoundingClientRect();
    if (from && to) setPrize({
      index:next.index, score:next.value-run.value, fruit:board[cells[0]],
      dx:from.x+from.width/2-to.x-to.width/2, dy:from.y+from.height/2-to.y-to.height/2,
    });
    select([]);
  }
  function cellAt(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const col = Math.floor(side * (e.clientX - rect.left) / rect.width);
    const row = Math.floor(side * (e.clientY - rect.top) / rect.height);
    return col >= 0 && col < side && row >= 0 && row < side ? row*side+col : -1;
  }
  function start(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current || e.button !== 0) return;
    const cell = cellAt(e);
    if (cell < 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = { id:e.pointerId, last:cell, moved:false, start:latest.current };
    extend(cell, true);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const drag = gesture.current;
    if (!drag || drag.id !== e.pointerId) return;
    const cell = cellAt(e);
    if (cell < 0 || cell === drag.last) return;
    // 빠른 드래그에서 건너뛴 칸도 직선상에 있으면 하나씩 판정한다.
    const first = drag.last;
    const step = first%side === cell%side ? side :
      Math.floor(first/side) === Math.floor(cell/side) ? 1 : Math.abs(first-cell);
    for (let i=first; i!==cell;) {
      i += Math.sign(cell-first)*step;
      extend(i, false);
    }
    drag.moved = true;
    drag.last = cell;
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== e.pointerId) return;
    move(e);
    if (gesture.current.moved) harvest();
    gesture.current = null;
  }
  function cancel(e: PointerEvent<HTMLDivElement>) {
    if (gesture.current?.id !== e.pointerId) return;
    select(gesture.current.start);
    gesture.current = null;
  }
  function key(e: KeyboardEvent<HTMLButtonElement>, cell: number) {
    if (gesture.current || e.altKey || e.ctrlKey || e.metaKey) return;
    const offset: Record<string,number> = { ArrowRight:1, ArrowLeft:-1, ArrowDown:side, ArrowUp:-side };
    if (Object.hasOwn(offset,e.key)) {
      const next = cell + offset[e.key];
      if (next>=0 && next<board.length && Math.abs(next%side-cell%side)<=1)
        (grid.current?.children[next] as HTMLButtonElement)?.focus({ preventScroll:true });
    } else if (e.key === "Escape") select([]);
    else if (e.key === "Backspace") select(latest.current.slice(0,-1));
    else if (e.key === "Enter" && score>0) harvest();
    else return;
    e.preventDefault();
  }
  const preview = path.length ? (score ? path.length+"개 · +"+score+"점" : (3-path.length)+"개 더 이어요") : "같은 과일 3개 이상";
  return (
    <section className={css.orchard} aria-label="과일 잇기">
      <FruitArt id={id}/>
      <div className={css.landscape} aria-hidden/>
      <div className={css.stage}>
        <div className={css.hud}>
          <div className={css.picker} ref={basket}>
            <div key={run.index} className={prize ? css.jump : ""}>
              <AvatarArt avatar={avatar} base={avatarBase} motion={score ? "cheer" : "idle"} className={css.hero}/>
            </div>
            <span className={css.basket} aria-hidden/>
            {prize && <svg key={"fly"+prize.index} aria-hidden className={css.fly}
              style={{"--dx":prize.dx+"px","--dy":prize.dy+"px"} as CSSProperties}><use href={"#"+id+"-"+prize.fruit}/></svg>}
          </div>
          <div className={css.result}>
            <span>수확 점수</span>
            <strong aria-live="polite">{run.value}<small>점</small></strong>
            {prize && <b key={prize.index} aria-hidden>+{prize.score}</b>}
          </div>
          <div className={css.hint}>
            <strong aria-live="polite">{preview}</strong>
            <span>상하좌우로 끌거나 탭</span>
          </div>
        </div>
        <div className={css.crate}>
          <div className={css.grid} ref={grid} role="group" aria-label="과일 밭. 방향키로 이동, 스페이스로 선택, Enter로 수확, Esc로 해제"
            onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={cancel}>
            {board.map((fruit,cell) => <button key={cell} type="button" tabIndex={cell===cursor ? 0 : -1}
              data-fruit-cell={cell} data-fruit={fruit} aria-pressed={path.includes(cell)}
              aria-label={(Math.floor(cell/side)+1)+"행 "+(cell%side+1)+"열 "+fruits[fruit]}
              onFocus={()=>setCursor(cell)} onKeyDown={e=>key(e,cell)}
              onClick={e=>{ if(e.detail===0 && !gesture.current)extend(cell,true); }}>
              <svg key={run.index} aria-hidden data-hint={!path.length && hint.includes(cell)}>
                <use href={"#"+id+"-"+fruit}/>
              </svg>
            </button>)}
          </div>
          <svg className={css.link} viewBox="0 0 60 60" aria-hidden>
            <polyline points={path.map(i=>(i%side*10+5)+","+(Math.floor(i/side)*10+5)).join(" ")}
              fill="none" stroke="#faff9b" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round"/>
          </svg>
        </div>
        <div className={css.actions}>
          <button type="button" disabled={!path.length} onClick={()=>select([])}><Undo2 size={17}/>해제</button>
          <button type="button" disabled={!score} onClick={harvest}><ShoppingBasket size={21}/>수확{score>0 && " +"+score}</button>
        </div>
      </div>
    </section>
  );
}
