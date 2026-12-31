"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Clock3, X } from "lucide-react";
import { GameArt, games } from "@/components/shared";
import { isArena, REFLEX_MAX_DELAY_MS, REFLEX_NO_RESPONSE_MS, type GameDef } from "@/game/engine";
import home from "@/content/home.json";
import css from "@/app/Home.module.css";

const covers: Record<string,string> = { tag: "/tag-party.png", blaster: "/blaster.webp", drive: "/water-drive.webp" };
const featured = home.featured.flatMap(id => games.filter(g => g.id === id));
const library = [...featured, ...games.filter(g => !home.featured.includes(g.id))];
const filters = ["전체", "개인전 전용", "조 대항전 가능"];
const mode = (game: GameDef) => isArena(game.kind) ? "개인전 전용" : "개인전 · 조 대항전";
const seconds = (game: GameDef) => game.kind === "reflex"
  ? (REFLEX_MAX_DELAY_MS + REFLEX_NO_RESPONSE_MS)/1000 : game.durationSec;

export function HomeHero() {
  const [slide, setSlide] = useState(0);
  const id = home.slides[slide];
  const name = games.find(game => game.id === id)?.name;
  const change = (by: number) => setSlide((slide + by + home.slides.length) % home.slides.length);
  return (
    <div className={css.showcase}>
      <div className={css.scene} data-cover={id}>
        <Image key={id} src={covers[id]} alt={name + " 게임 일러스트"} fill preload={slide === 0} unoptimized />
      </div>
      <div className={css.slider}>
        <span aria-live="polite">{name}</span>
        <button type="button" aria-label="이전 게임 이미지" onClick={() => change(-1)}><ChevronLeft size={18}/></button>
        <button type="button" aria-label="다음 게임 이미지" onClick={() => change(1)}><ChevronRight size={18}/></button>
      </div>
    </div>
  );
}

function Artwork({game}: {game:GameDef}) {
  const wide = ["blaster","drive","water","flight"].includes(game.id);
  return <div className={css.art} data-wide={wide}><GameArt game={game} compact /></div>;
}

export function HomeGames() {
  const [filter,setFilter] = useState(0);
  const [expanded,setExpanded] = useState(false);
  const [selected,setSelected] = useState<GameDef>();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = library.filter(g => !filter || isArena(g.kind) === (filter === 1));
  return (
    <section className={css.games} id="games" aria-labelledby="games-title">
      <div className={css.gameHead}>
        <h2 id="games-title">게임 둘러보기 <span>{list.length}종</span></h2>
        <div className={css.filters} role="group" aria-label="게임 분류">
          {filters.map((label,index) => <button key={label} type="button" aria-pressed={filter === index}
            onClick={()=>{setFilter(index);setExpanded(false);}}>{label}</button>)}
        </div>
      </div>
      <ul className={css.library}>
        {(expanded ? list : list.slice(0,8)).map(game => <li key={game.id}>
          <button type="button" aria-haspopup="dialog" onClick={() => {
            setSelected(game);
            dialog.current?.showModal();
          }}>
            <Artwork game={game}/>
            <div className={css.caption}>
              <h3>{game.name}<ArrowRight size={17} aria-hidden/></h3>
              <p>{mode(game)}<span><Clock3 size={13} aria-hidden/>{seconds(game)}초</span></p>
            </div>
          </button>
        </li>)}
      </ul>
      {list.length > 8 && <button type="button" className={css.more} aria-expanded={expanded}
        onClick={e => {
          setExpanded(!expanded);
          if (expanded) e.currentTarget.closest("section")?.scrollIntoView();
        }}>{expanded ? "목록 접기" : `게임 ${list.length}종 모두 보기`}<ChevronDown size={16} aria-hidden/></button>}
      <dialog className={css.dialog} ref={dialog} aria-labelledby="game-title"
        onClick={e=>{if (e.target === e.currentTarget) dialog.current?.close();}}>
        <div>
          <button type="button" aria-label="게임 안내 닫기" onClick={()=>dialog.current?.close()}><X size={22}/></button>
          {selected && <>
            <Artwork game={selected}/>
            <div className={css.rules}>
              <strong>{mode(selected)} · 기본 {seconds(selected)}초</strong>
              <h2 id="game-title">{selected.name}</h2>
              <p>{selected.summary}</p>
              <ol>{selected.rules.map(rule => <li key={rule}>{rule}</li>)}</ol>
              <a className={css.primary} href="/backstage/">{home.create}<ArrowRight size={18} aria-hidden/></a>
            </div>
          </>}
        </div>
      </dialog>
    </section>
  );
}
