"use client";

import { ChevronLeft, ChevronRight, LayoutGrid, Radio, UserRound } from "lucide-react";
import { memo, useEffect, useMemo, useState } from "react";
import { newRun, type GameDef } from "@/game/engine";
import type { PlazaPlayer, PlazaScores, SpectatorFeed, TeamView } from "@/game/protocol";
import { BatonView } from "../BatonView";
import { PlayerStage } from "../play/PlayerStage";
import css from "./LiveGames.module.css";

type Props = {
  def: GameDef;
  players: PlazaPlayer[];
  teams: TeamView[];
  report: PlazaScores;
};

const observed = { type: "observed" } as const;
const size = 4;
const neon = ["#50f6ff","#ff79ce","#ffde69","#a5fc79"];

// 조별로 한 명씩 배치한다. 추월해도 무대 위치는 유지하고 등수만 바꾼다.
function splitScreen(players: PlazaPlayer[], teamCount: number) {
  if (teamCount < 2) return players;
  const groups = new Map<string, number>();
  return players.map(player => {
    const order = groups.get(player.teamId) ?? 0;
    groups.set(player.teamId, order + 1);
    return {player, order};
  }).sort((a,b) => a.order-b.order).map(e=>e.player);
}

export const LiveGames = memo(function LiveGames({ def, players, teams, report }: Props) {
  const [page, setPage] = useState(0);
  const [pin, setPin] = useState<string>();
  const [auto, setAuto] = useState(true);
  const groups = useMemo(()=>splitScreen(players, teams.length),[players,teams.length]);
  const pages = Math.ceil(players.length/size);
  const current = page % Math.max(pages,1);
  const focus = pin && players.find(p=>p.id===pin);
  if (pin && !focus) setPin(undefined);
  const visible = focus ? [focus] : groups.slice(current*size,(current+1)*size);
  useEffect(()=>{
    if (!auto || focus || pages<=1) return;
    const timer = setInterval(()=>setPage(p=>(p+1)%pages),6000);
    return ()=>clearInterval(timer);
  },[auto,focus,pages]);
  const teamById = new Map(teams.map(t=>[t.id,t]));
  // 순위가 이미 서버에서 계산되어 있으므로 전광판에서는 정렬과 동점 판정을 반복하지 않는다.
  const {feedById,roster} = useMemo(()=>{
    const feedById = new Map<string,SpectatorFeed>();
    const byId = new Map(players.map(p=>[p.id,p]));
    const roster:PlazaPlayer[] = [];
    for(const feed of report.feeds??[]) {
      const id=report.scores[feed[0]][0];
      const player=byId.get(id);
      if(!player)continue;
      feedById.set(id,feed);
      roster.push(player);
    }
    for(const p of players) if(!feedById.has(p.id)) roster.push(p);
    return {feedById,roster};
  },[players,report]);
  const seats = visible.map((p,i)=>{
    const feed=feedById.get(p.id);
    const team=teamById.get(p.teamId);
    const run={...newRun(),played:!!feed,value:feed?.[2]??0,wrong:feed?.[3]??0,out:feed?.[4]===2};
    return {...p, name:p.nickname, team, color:team?.color??neon[i], run, value:run.value,
      rank:feed?.[1], done:run.out||feed?.[4]===1, label:feed?report.scores[feed[0]][1]:"대기"};
  });
  const move=(delta:number)=>{
    setPin(undefined);
    setAuto(false);
    setPage((current+delta+pages)%pages);
  };
  const grid=()=>{
    setPin(undefined);
    setAuto(true);
  };
  return <section className={css.board} aria-label="경기 생중계">
    <div className={css.program}>
      <div className={css.toolbar}>
        <strong><Radio size={18}/>생중계</strong>
        <span>{focus?"선수 고정":pages>1 ? (current+1)+" / "+pages : "동시 관전"}</span>
        {!focus && pages>1 && <>
          <button type="button" aria-label="이전 선수 보기" onClick={()=>move(-1)}><ChevronLeft/></button>
          <button type="button" aria-label="다음 선수 보기" onClick={()=>move(1)}><ChevronRight/></button>
        </>}
        {(focus||pages>1) && <button type="button" onClick={()=>focus?grid():setAuto(a=>!a)} aria-pressed={!focus&&auto}>
          <LayoutGrid size={18}/>{focus?"분할 보기":auto?"자동 넘김":"넘김 멈춤"}</button>}
      </div>
      {def.id==="shake" ? <div className={css.concert}>
        <div className={css.performance}><BatonView players={seats}/></div>
        <div className={css.captionRow}>
          {seats.map(p=><button key={p.id} type="button" onClick={()=>focus?grid():setPin(p.id)}
              style={{borderColor:p.color}} aria-label={p.name+" 응원봉 보기"}>
            <span>{p.rank && p.rank+"위 "}{p.name}</span>
            <strong style={{color:p.color}} key={p.value}>{p.label}</strong>
          </button>)}
        </div>
      </div> : <div className={css.grid} data-size={seats.length}>
        {seats.map(p=><button key={p.id} className={css.tile} type="button" onClick={()=>focus?grid():setPin(p.id)}
          aria-label={p.name+" 경기 보기"}>
          <div className={css.scene}>
            <PlayerStage broadcast def={def} input={observed} done={p.done} run={p.run}
              avatar={p.avatar} avatarBase={p.avatarBase}/>
          </div>
          <div className={css.lower}>
            <b style={{color:p.color}}>{p.rank?p.rank+"위":"–"}</b>
            <span>{p.team && <small style={{color:p.color}}>{p.team.name} · </small>}{p.name}</span>
            <strong key={p.label}>{p.label}</strong>
          </div>
        </button>)}
      </div>}
    </div>
    <aside className={css.ranks}>
      <h3>개인 순위 <small>{feedById.size}명 기록</small></h3>
      <div>
        {roster.map(p=>{
          const feed=feedById.get(p.id);
          const team=teamById.get(p.teamId);
          return <button key={p.id} type="button" onClick={()=>focus && focus.id===p.id ? grid() : setPin(p.id)}
            aria-label={p.nickname+" 시점 고정"} aria-pressed={!!focus&&focus.id===p.id}
            data-live={visible.includes(p)}>
            <b>{feed?.[1]??"–"}</b>
            {team && <i style={{background:team.color}} title={team.name}/>}
            <span>{p.nickname}</span>
            <small>{feed ? report.scores[feed[0]][1] : "대기"}</small>
          </button>;
        })}
      </div>
      <footer><UserRound size={15}/>선수를 누르면 크게 보여요</footer>
    </aside>
  </section>;
});
