"use client";

import { useState } from "react";
import { Brain, Check, ChevronDown, Flag, Footprints, ListOrdered, Sprout, Timer, Users, type LucideIcon } from "lucide-react";
import programs from "@/content/programs.json";
import budgetText from "@/content/roundBudget.json";
import type { GameDef } from "@/game/engine";
import { COUNTDOWN_MS, type StageView } from "@/game/protocol";
import { roundBudget } from "@/game/roundBudget";
import css from "./GamePrograms.module.css";

type Props = {
  stage: Pick<StageView, "code" | "access" | "phase" | "mode">;
  available: GameDef[];
  counts: ReadonlyMap<string, number>;
  remainingMs: number;
  tooLong: ReadonlySet<string>;
  onPick: (gameId: string) => void;
};

const icons: Record<string, LucideIcon> = {
  picnic: Sprout, crowd: Users, quick: Timer, brain: Brain, sports: Flag, battle: Footprints,
};

function playTime(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return [minutes && minutes + "분", rest && rest + "초"].filter(Boolean).join(" ");
}

export function GamePrograms({ stage, available, counts, remainingMs, tooLong, onPick }: Props) {
  const storageKey = "gameProgram:" + stage.code;
  const [chosen, setChosen] = useState(() => {
    try { return sessionStorage.getItem(storageKey); } catch { return null; }
  });
  const [expanded, setExpanded] = useState(true);
  if (stage.phase !== "select") return null;

  const byId = new Map(available.map(game => [game.id, game]));
  const choices = programs.filter(program => stage.mode === "solo" || program.id === "picnic").map(program => ({
    ...program,
    games: program.games.map(id => byId.get(id)).filter(game => game !== undefined),
  })).filter(program => program.games.length > 0);
  const preferred = chosen ?? (stage.access === "trial" ? "quick" : "crowd");
  const current = choices.find(program => program.id === preferred) ?? choices[0];
  if (!current) return null;

  // 룰 화면에서 돌아오거나 재경기를 해도 완료된 게임 종류만 한 번씩 반영한다.
  const remaining = current.games.filter(game => !counts.has(game.id));
  const budget = roundBudget(remainingMs, COUNTDOWN_MS, remaining);
  const next = remaining.find(game => !tooLong.has(game.id));
  function select(id: string) {
    setChosen(id);
    try { sessionStorage.setItem(storageKey, id); } catch { /* 저장이 차단돼도 라운드 사이에는 선택을 유지한다. */ }
  }

  return (
    <section className={css.programs} aria-label="행사별 추천 순서">
      <button type="button" className={css.toggle} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        <ListOrdered aria-hidden size={19} />
        행사별 추천 순서
        <span>{expanded ? "접기" : current.name}</span>
        <ChevronDown aria-hidden size={16} />
      </button>
      {expanded && <>
        <div className={css.choices} role="group" aria-label="행사 유형">
          {choices.map(program => {
            const Icon = icons[program.id] ?? ListOrdered;
            return (
              <button key={program.id} type="button" onClick={() => select(program.id)} aria-pressed={current.id === program.id}>
                <Icon aria-hidden size={18} />
                <b>{program.name}</b>
                <small>{program.games.length}게임 · {playTime(roundBudget(remainingMs, COUNTDOWN_MS, program.games).requiredMs)}</small>
              </button>
            );
          })}
        </div>
        <p className={css.tip}>{current.tip}</p>
        <div className={css.summary}>
          <strong role="status">{remaining.length > 0
            ? `남은 순서 ${remaining.length}/${current.games.length}게임 · ${playTime(budget.requiredMs)}`
            : "추천 순서를 모두 마쳤어요. 원하는 게임을 다시 골라도 돼요."}</strong>
          <span>{budgetText.courseTime}</span>
        </div>
        {(!budget.fits || budget.tight) && <p className={css.warning} role="status">
          {budget.fits ? budgetText.tight : budgetText.courseWarning}
        </p>}
        <ol className={css.sequence} aria-label={current.name + " 추천 순서"}>
          {current.games.map((game, index) => {
            const done = counts.has(game.id);
            return (
              <li key={game.id}>
                <button type="button" data-done={done} aria-current={game === next ? "step" : undefined}
                  onClick={() => onPick(game.id)}>
                  <span className={css.number}>{done ? <Check aria-hidden size={16}/> : index + 1}</span>
                  <b>{game.name}</b>
                  <small data-short={tooLong.has(game.id)}>{game.durationSec}초{game === next ? " · 다음 추천" : done ? " · 완료" : tooLong.has(game.id) ? " · " + budgetText.tooLong : ""}</small>
                </button>
              </li>
            );
          })}
        </ol>
        <p className={css.help}>순서에 상관없이 게임을 누르면 룰 안내가 열려요. 진행자가 ‘시작!’을 눌러야 게임이 시작돼요.</p>
      </>}
    </section>
  );
}
