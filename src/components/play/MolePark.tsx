"use client";

import { useState } from "react";
import { AvatarArt } from "@/components/AvatarArt";
import { decodeStyle, type AvatarBase } from "@/game/avatar";
import styles from "./MolePark.module.css";

type Props = {
  avatar: string | null;
  avatarBase: AvatarBase;
  target: number;
  score: number;
  locked: boolean;
  answer: (hole: number) => void;
};

function Mallet() {
  return <span aria-hidden className={styles.mallet}><i /><b>★</b></span>;
}

export function MolePark({ avatar, avatarBase, target, score, locked, answer }: Props) {
  const style = decodeStyle(avatarBase);
  const [hit, setHit] = useState<{ id: number; hole: number; caught: boolean }>();
  function strike(hole: number) {
    if (locked) return;
    setHit(last => ({ id: (last?.id ?? 0) + 1, hole, caught: hole === target }));
    answer(hole);
  }
  return (
    <div className={styles.park}>
      <div className={styles.stage}>
        <div className={styles.player} data-suit={style.suit} data-equipped={style.item !== "none"}>
          <div key={hit?.id} className={hit && styles.swing}>
            <AvatarArt avatar={avatar} base={avatarBase} className={styles.hero} />
            <Mallet />
          </div>
        </div>
        <div className={styles.score}>
          <strong>{score}</strong> 마리
          {locked && <span role="status">잠깐 멈춤!</span>}
        </div>
        <div className={styles.field}>
          {Array.from({ length: 9 }, (_, hole) => (
            <button type="button" key={hole} aria-label={`${hole + 1}번 구멍${hole === target ? " 두더지" : ""}`}
              aria-disabled={locked} onPointerDown={event => { if (event.button === 0) strike(hole); }}
              onClick={event => { if (event.detail === 0) strike(hole); }}>
              <span className={styles.hole} />
              {hole === target && <span key={score} className={styles.mole} />}
              {hit?.hole === hole && (
                <span key={hit.id} aria-hidden className={styles.impact}>
                  <Mallet />
                  <em>{hit.caught ? "+1" : "앗!"}</em>
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
