"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Flag, Gem, Hourglass } from "lucide-react";
import { CLAIM_MS } from "@/game/territory";
import { TEAM_COLORS, type Personal, type StageView } from "@/game/protocol";
import { AvatarArt } from "./AvatarArt";
import css from "./TerritoryGame.module.css";

type Props = {
  stage: StageView;
  personal?: Personal;
  send?: (message: { t:"claim"; startedAt:number; board:number; cell:number }) => boolean;
  timeLeft?: number;
  rank?: number;
  score?: number;
};

function Jewel() {
  return <svg className={css.jewel} viewBox="0 0 48 43" aria-hidden>
    <path d="M3 15 13 3h22l10 12-21 25Z" fill="#0286cd" stroke="#135886" strokeWidth="3" strokeLinejoin="round" />
    <path d="M3 15 13 3h22l10 12z" fill="#7cfeff"/><path d="M3 15h13l8 25z" fill="#15cdff"/>
    <path d="M16 15 24 3l8 12-8 25z" fill="#4af5ff"/><path d="m13 3 3 12 8-12zM3 15h42l-29 3z" fill="white"/>
  </svg>;
}

export function TerritoryGame({ stage, personal, send, timeLeft, rank, score }: Props) {
  const [pending, setPending] = useState<{cell:number; board:number} | null>(null);
  const cooldown = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (cooldown.current !== null) clearTimeout(cooldown.current); }, []);
  const { land, startedAt } = stage;
  if (!land || startedAt === null) return null;
  const { cells, gems, size, board } = land;
  const mine = personal?.landSide;
  const team = stage.mode === "team";
  const color = (n: number) => stage.teams[n - 1]?.color ?? TEAM_COLORS[(n - 1) % TEAM_COLORS.length];
  const label = (n: number) => team ? stage.teams[n - 1]?.name : n + "번";
  const left = cells.filter(n => !n).length;

  function place(cell: number) {
    if (!mine || !send || !timeLeft || startedAt === null || cooldown.current !== null || cells[cell]) return;
    if (send({ t: "claim", startedAt, board, cell })) {
      setPending({cell, board});
      cooldown.current = setTimeout(() => {
        cooldown.current = null;
        setPending(null);
      }, CLAIM_MS);
    }
  }

  return <section className={css.sea} data-screen={!personal} aria-label="땅따먹기">
    <div className={css.layout}>
      <div className={css.info}>
        <div className={css.top}>
          <b>땅따먹기</b>
          <span>{board}판 · 빈 땅 {left}칸</span>
          {personal && <strong data-low={(timeLeft ?? 0) <= 5}><Hourglass size={15}/>{timeLeft}초</strong>}
        </div>
        {personal ? <div className={css.identity}>
          <AvatarArt avatar={personal.avatar} base={personal.avatarBase} className={css.avatar} motion="idle"/>
          {mine && <div className={css.side}>
            <span>{team ? "우리 조" : "내 깃발"}</span>
            <b style={{color: color(mine)}}><Flag aria-hidden size={17} fill="currentColor"/>
              <span>{team ? mine + " · " : ""}{label(mine)}</span>
            </b>
          </div>}
          <div className={css.score} aria-live="polite">
            <b key={score}>{score}점</b>{rank && <span>현재 {rank}등</span>}
          </div>
        </div> : <div className={css.leaders}>
          <h3>실시간 선두</h3>
          {stage.top.slice(0,5).map((p,i) => <p key={i}>
            {p.landSide && <b style={{background:color(p.landSide)}}>{p.landSide}</b>}
            <span>{p.nickname}</span><strong>{p.label}</strong>
          </p>)}
          {!stage.top.length && <p>첫 깃발을 꽂아 보세요!</p>}
        </div>}
        <div className={css.legend}>
          <span><Gem size={17} color="#73ffff"/>보석 +2</span>
          <span>가로·세로로 감싸면 내 땅!</span>
        </div>
      </div>
      <div className={css.board} key={board} style={{"--n":size} as CSSProperties} role="group" aria-label={board+"번째 지도"}>
        {cells.map((owner,i) => {
          const jewel = !owner && gems.includes(i);
          const self = owner === mine;
          const Tag = personal ? "button" : "div";
          return <Tag key={i} disabled={!!owner || !mine} data-land={i} data-owner={owner}
            aria-label={`${Math.floor(i / size) + 1}행 ${i % size + 1}열 ${owner ? label(owner) + " 땅" : jewel ? "보석" : "빈 땅"}`}
            className={css.tile} data-mine={self} data-pending={!owner && pending?.cell === i && pending.board === board}
            style={owner ? {"--side":color(owner)} as CSSProperties : undefined}
            onClick={personal ? () => place(i) : undefined}>
            {owner ? <span key={owner} className={css.flag}>{owner}</span> : jewel ? <Jewel/> : null}
          </Tag>;
        })}
      </div>
      {personal && <div className={css.ready} role="status" data-busy={!!pending}>
        <Flag size={17} fill="currentColor" /> {pending ? "다음 깃발 준비 중" : "빈 땅을 눌러 깃발 꽂기"}
        {pending && <i style={{ animationDuration: CLAIM_MS+"ms" }} />}
      </div>}
    </div>
  </section>;
}
