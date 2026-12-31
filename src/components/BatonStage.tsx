"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import type { AvatarBase } from "@/game/avatar";
import { AvatarArt } from "./AvatarArt";
import type { batonWorld } from "./BatonWorld";
import css from "./BatonStage.module.css";

export type BatonPlayer = {
  id: string;
  name: string;
  avatar: string | null;
  avatarBase: AvatarBase;
  value: number;
  color?: string;
};

const palette = ["#28faff", "#ff58b7", "#ffcd35", "#9dfc53"];
export const batonColor = (p: BatonPlayer, i: number) => p.color || palette[i % palette.length];

function motion(value: number) {
  return { value, pending: 0, phase: 1, reverse: false, duration: .38 };
}

// 점수 패킷 하나에 여러 흔들기가 들어와도 이전 동작을 끊지 않고 차례로 소화한다.
function advance(state: ReturnType<typeof motion>, dt: number) {
  while (dt > 0) {
    if (state.phase >= 1) {
      if (!state.pending) break;
      state.duration = Math.max(.108, .36 / (1 + .57 * (state.pending - 1)));
      state.pending--;
      state.phase = 0;
      state.reverse = !state.reverse;
    }
    if (state.pending) state.duration = Math.min(state.duration, .185);
    const left = (1 - state.phase) * state.duration;
    state.phase = dt < left ? state.phase + dt / state.duration : 1;
    dt -= left;
  }
}

export function BatonStage({ players, reduced = false }: { players: readonly BatonPlayer[]; reduced?: boolean }) {
  const surface = useRef<HTMLCanvasElement>(null);
  const fallback = useRef<HTMLDivElement>(null);
  const states = useRef(new Map<string, ReturnType<typeof motion>>());
  const latest = useRef({ players, reduced });
  useLayoutEffect(() => {
    latest.current = { players, reduced };
    for (const id of states.current.keys()) if (!players.some(p => p.id === id)) states.current.delete(id);
    for (const p of players) {
      const prev = states.current.get(p.id);
      if (!prev || p.value < prev.value) states.current.set(p.id, motion(p.value));
      else {
        prev.pending += Math.max(0, Math.floor(p.value) - Math.floor(prev.value));
        prev.value = p.value;
      }
    }
  }, [players, reduced]);

  useEffect(() => {
    const canvas = surface.current!, backup = fallback.current!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let world: ReturnType<typeof batonWorld>, closed = false;
    let last = 0, timer = 0;
    function lost() {
      world?.dispose();
      world = undefined;
      canvas.hidden = true;
      backup.hidden = false;
    }
    canvas.addEventListener("webglcontextlost", lost);
    import("./BatonWorld").then(({ batonWorld }) => {
      if (closed) return;
      world = batonWorld(canvas);
      if (world) {
        canvas.hidden = false;
        backup.hidden = true;
      } else lost();
    }).catch(lost);

    function draw(now: number) {
      timer = requestAnimationFrame(draw);
      const { players, reduced } = latest.current;
      const still = reduced || media.matches;
      if (still && now - last < 60) return;
      const dt = Math.min(.08, (now - last) / 1000);
      last = now;
      const width = backup.parentElement!.clientWidth, height = backup.parentElement!.clientHeight;
      if (!width || !height || !players.length) return;
      world?.layout(width, height, players, dt);
      for (let i = 0; i < players.length; i++) {
        const state = states.current.get(players[i].id)!;
        advance(state, dt);
        if (world) {
          world.pose(i, state.phase, state.reverse, now / 1000, still);
        } else {
          const slot = backup.children[i] as HTMLElement;
          const swing = state.reverse ? state.phase : 1 - state.phase;
          slot.style.setProperty("--swing", (still ? -35 : -43 + swing * 127) + "deg");
          slot.style.setProperty("--lean", (still ? 0 : (swing - .5) * 11) + "deg");
          slot.dataset.hit = String(state.phase < .9);
        }
      }
      world?.render();
    }
    timer = requestAnimationFrame(draw);
    return () => {
      closed = true;
      cancelAnimationFrame(timer);
      canvas.removeEventListener("webglcontextlost", lost);
      world?.dispose();
    };
  }, []);

  return <div className={css.stage} aria-hidden="true">
    <div className={css.grid}/>
    <div className={css.lights}/>
    <canvas ref={surface} className={css.canvas}/>
    <div ref={fallback} className={css.fallback}>
      {players.map((p,i) => <div className={css.slot} key={p.id} style={{ "--accent": batonColor(p,i) } as CSSProperties}>
        <div className={css.sprite}>
          <AvatarArt avatar={p.avatar} base={p.avatarBase} className={css.figure} motion="still"/>
          <span className={css.stick}/>
        </div>
      </div>)}
    </div>
  </div>;
}
