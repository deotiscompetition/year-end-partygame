"use client";

import { useCallback, useRef } from "react";
import { WandSparkles } from "lucide-react";
import type { AvatarBase } from "@/game/avatar";
import type { GameInput, Run } from "@/game/engine";
import { BatonView } from "../BatonView";
import { useShake } from "../useShake";
import css from "./ShakePad.module.css";

type Props = {
  run: Run; act: (input: GameInput) => Run;
  avatar: string | null; avatarBase: AvatarBase; playerId: string;
};

export function ShakePad({ run, act, avatar, avatarBase, playerId }: Props) {
  const previous = useRef(-Infinity);
  const swing = useCallback(() => {
    // 버튼을 누를 때 발생하는 센서 진동과, 한 동작에서 중복되는 이벤트를 한 번만 센다.
    const now = performance.now();
    if (now - previous.current < 120) return;
    previous.current = now;
    act({ type: "count", n: 1 });
  }, [act]);
  useShake(true, swing);

  return <div className={css.stage}>
    <div className={css.scene}>
      <BatonView players={[{id: playerId, name: "나", avatar, avatarBase, value: run.value}]} />
    </div>
    <div className={css.reading}>
      <span>응원봉 스윙</span>
      <strong key={run.value}>{run.value}<small>회</small></strong>
    </div>
    <div className={css.pad}>
      <p>폰을 꼭 쥐고 가볍게 흔들거나</p>
      <button type="button" onPointerDown={e => { if (e.button === 0) swing(); }}
        onClick={e => { if (!e.detail) swing(); }}><WandSparkles aria-hidden />휘두르기</button>
    </div>
  </div>;
}
