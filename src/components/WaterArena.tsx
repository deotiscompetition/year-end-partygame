"use client";

import { memo, useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { Bubbles, ChevronUp, Droplet, Heart, Shield, Waves, Zap } from "lucide-react";
import type { TagLooks } from "@/game/protocol";
import type { WaterFrame } from "@/game/water";
import { AvatarArt } from "./AvatarArt";
import { paintField } from "./WaterField";
import css from "./WaterArena.module.css";

type Props = {
  frame: WaterFrame | null;
  looks: TagLooks;
  playerId?: string;
  onMove?: (x: number, y: number) => void;
  onDrop?: () => void;
  onBlock?: (active: boolean) => void;
};
type Player = WaterFrame["players"][number];
type Terrain = Pick<WaterFrame, "size" | "walls" | "crates">;
const boosts = {
  speed: { Icon: Zap, label: "속도" },
  capacity: { Icon: Bubbles, label: "투척" },
  power: { Icon: Waves, label: "거리" },
};

function Duck() {
  return (
    <svg viewBox="0 0 100 68" className={css.duck} aria-hidden="true">
      <path fill="#ffae18" stroke="#aa5917" strokeWidth="2" d="M4 30Q15 41 50 41Q81 41 93 30C105 63 68 64 49 64S-2 58 4 30Z" />
      <path fill="#ffe749" d="M4 29Q49 50 93 29Q95 42 82 48Q45 63 10 46Q4 42 4 29" />
      <ellipse cx="56" cy="44" rx="18" ry="6" fill="#ffd02a" />
      <path d="M14 34Q23 41 34 41" fill="none" stroke="#fffbc2" strokeWidth="5" strokeLinecap="round" />
      <circle cx="73" cy="25" r="21" fill="#ffca21" stroke="#bf7518" strokeWidth="2" />
      <circle cx="73" cy="22" r="18" fill="#ffe446" />
      <ellipse cx="67" cy="12" rx="7" ry="3" fill="#fffbb6" />
      <circle cx="77" cy="21" r="3.3" fill="#25254b" />
      <ellipse cx="90" cy="29" rx="10" ry="5" fill="#ff7128" />
      <circle cx="68" cy="29" r="4" fill="#ff9582" />
    </svg>
  );
}

// 셀 배열은 매 서버 프레임마다 새로 도착하지만 지형이 달라질 때만 다시 그린다.
const Floor = memo(function Floor({ size, walls, crates }: Terrain) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    if (canvas.current) paintField(canvas.current, { size, walls, crates });
  }, [size, walls, crates]);
  return <canvas ref={canvas} className={css.layer} />;
}, (a, b) => a.size === b.size && a.walls.join() === b.walls.join() && a.crates.join() === b.crates.join());

function at(x: number, y: number): CSSProperties {
  return { transform: `translate3d(${100 * x}%,${100 * y}%,0)` };
}

function Balloon({ ball, own }: { ball: WaterFrame["bombs"][number]; own: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(ball);
  useLayoutEffect(() => {
    const last = previous.current;
    // 서버 배열에서 앞 풍선이 터져 인덱스가 바뀌면 다른 투척 경로로 이어 그리지 않는다.
    if (ref.current) {
      const jump = ball.ms > last.ms || Math.hypot(last.x - ball.x, last.y - ball.y) > 1.6;
      ref.current.style.transitionDuration = jump ? "0ms" : "";
    }
    previous.current = ball;
  }, [ball]);
  return <div ref={ref} className={`${css.cell} ${css.ball}`} style={at(ball.x, ball.y)} data-own={own}><i /></div>;
}

function Swimmer({ player: p, look, mine, size }: {
  player: Player; look?: TagLooks[string]; mine: boolean; size: number;
}) {
  const captive = p.trappedMs > 0;
  return (
    <div className={`${css.cell} ${css.swimmer}`} style={at(p.x, p.y)} data-mine={mine} data-moving={p.moving} data-ride={p.ride} data-critical={p.hp === 1}
      data-top={p.y < 1} data-edge={p.x < 1 ? "left" : p.x > size - 2 ? "right" : undefined}>
      <span className={css.wake} />
      <AvatarArt motion="play" className={css.avatar} avatar={look?.avatar ?? null} base={look?.avatarBase} />
      {p.ride && <Duck />}
      {captive ? (
        <span className={css.prison}><b>{Math.ceil(p.trappedMs / 1000)}</b></span>
      ) : (
        <>
          {p.shield && <span className={css.immunity}><Shield /></span>}
          {(mine || p.blocking) && (
            <span className={css.aim} data-block={p.blocking}
              style={{ transform: `rotate(${Math.atan2(p.dy, p.dx)}rad)` }} />
          )}
        </>
      )}
      <span className={css.name}>{mine ? "나" : p.name}</span>
    </div>
  );
}

function Pool({ frame, looks, playerId, me }: Pick<Props, "looks" | "playerId"> & { frame: WaterFrame; me?: Player }) {
  const { size, walls, crates, players, items, bombs, splashes } = frame;
  const span = me ? Math.min(11, size) : size;
  const offset = (pos: number) => Math.max(0, Math.min(size - span, pos + 0.5 - span / 2));
  const left = offset(me?.x ?? 0);
  const top = offset(me?.y ?? 0);
  const visible = (x: number, y: number) => x >= left - 2 && x <= left + span + 1 && y >= top - 2 && y <= top + span + 1;
  return (
    <div className={css.pool} aria-hidden="true">
      <div className={css.window}>
        <div className={css.map} style={{
          "--tile": `${100 / size}%`, width: `${100 * size / span}%`,
          transform: `translate3d(${-100 * left / size}%,${-100 * top / size}%,0)`,
        } as CSSProperties}>
          <Floor size={size} walls={walls} crates={crates} />
          {items.map(({ cell, kind }) => {
            const x = cell % size, y = Math.floor(cell / size);
            if (!visible(x, y)) return null;
            const Icon = kind === "ride" ? Duck : boosts[kind].Icon;
            return <div key={cell} className={`${css.cell} ${css.item}`} style={at(x, y)}>
              <span data-boost={kind}><Icon /></span>
            </div>;
          })}
          {splashes.map(cell => (
            <div className={`${css.cell} ${css.spray}`} style={at(cell % size, Math.floor(cell / size))} key={cell}>
              <svg viewBox="0 0 100 100" fill="#04c5ff" stroke="white" strokeWidth="4" strokeLinejoin="round">
                <path d="M16 71Q25 57 7 42Q22 38 34 49Q27 29 34 18Q46 25 50 43Q55 26 72 19Q72 39 65 50Q82 34 94 43Q75 55 84 71Q50 96 16 71Z" />
                <ellipse cx="50" cy="68" rx="27" ry="9" fill="#85ffff" />
                <circle cx="14" cy="21" r="6" /><circle cx="86" cy="23" r="5" /><circle cx="53" cy="9" r="6" />
              </svg>
            </div>
          ))}
          {players.map(p => visible(p.x, p.y) && (
            <Swimmer key={p.id} player={p} look={looks[p.id]} mine={p.id === playerId} size={size} />
          ))}
          {bombs.map((ball, i) => visible(ball.x, ball.y) && (
            <Balloon key={ball.owner + ":" + i} ball={ball} own={ball.owner === playerId} />
          ))}
        </div>
      </div>
    </div>
  );
}

function Meters({ me, look }: { me?: Player; look?: TagLooks[string] }) {
  return (
    <div className={css.stats}>
      <div className={css.profile}>
        <AvatarArt className={css.portrait} avatar={look?.avatar ?? null} base={look?.avatarBase} />
        <div>
          <strong>{me?.score ?? 0}점</strong>
          <span className={css.hp} aria-label={`체력 ${me?.hp ?? 0} / 3`}>
            {[1, 2, 3].map(n => <Heart key={n} data-full={n <= (me?.hp ?? 0)} />)}
          </span>
        </div>
      </div>
      {(["speed", "capacity", "power"] as const).map(kind => {
        const { Icon, label } = boosts[kind];
        return (
          <div className={css.stat} key={kind} data-boost={kind}>
            <Icon /><span>{label}</span><b>{me?.[kind] ?? 1}</b>
          </div>
        );
      })}
      {me?.ride && <span className={css.riding} role="img" aria-label="오리 튜브 탑승 중"><Duck /></span>}
    </div>
  );
}

function Controls({ playerId, me, onMove, onDrop, onBlock }: Pick<Props, "playerId" | "onMove" | "onDrop" | "onBlock"> & { me?: Player }) {
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const block = useRef<HTMLButtonElement>(null);
  const current = useRef({ onMove, onDrop, onBlock, me });
  const captive = !me || me.trappedMs > 0;
  const cool = me?.blockCooldownMs ?? 0;
  useLayoutEffect(() => { current.current = { onMove, onDrop, onBlock, me }; }, [onMove, onDrop, onBlock, me]);

  useEffect(() => {
    const base = pad.current, stick = knob.current, guard = block.current;
    if (!base || !stick || !guard || captive) return;
    const keys = new Set<string>();
    const holds = new Set<string>();
    const controller = new AbortController();
    const { signal } = controller;
    let pointer: number | null = null;
    let blocking = false;
    let lastX = 0, lastY = 0;
    function move(x: number, y: number) {
      if (lastX === x && lastY === y) return;
      lastX = x;
      lastY = y;
      current.current.onMove?.(x, y);
    }
    function keyboardMove() {
      const x = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
      const y = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
      const length = Math.max(1, Math.hypot(x, y));
      stick!.style.transform = `translate(${x / length * 68}%, ${y / length * 68}%)`;
      move(x / length, y / length);
    }
    function defend() {
      const active = holds.size > 0;
      if (active === blocking || (active && current.current.me?.blockCooldownMs)) return;
      blocking = active;
      current.current.onBlock?.(active);
    }
    function key(e: KeyboardEvent) {
      const down = e.type === "keydown";
      if (down && (e.altKey || e.ctrlKey || e.metaKey ||
        e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("input,select,textarea")))) return;
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        if (e.repeat) return;
        if (down) keys.add(e.key); else keys.delete(e.key);
        if (pointer === null) keyboardMove();
      } else if (e.key === "Shift") {
        if (e.repeat) return;
        if (down) holds.add(e.code); else holds.delete(e.code);
        defend();
      } else if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        if (down && !e.repeat) current.current.onDrop?.();
      }
    }
    function drag(e: PointerEvent) {
      if (e.pointerId !== pointer) return;
      const rect = base!.getBoundingClientRect();
      const dx = e.clientX - rect.left - rect.width / 2;
      const dy = e.clientY - rect.top - rect.height / 2;
      const length = Math.hypot(dx, dy);
      const limit = Math.max(rect.width * 0.29, length, 1);
      stick!.style.transform = `translate(${dx / limit * 68}%, ${dy / limit * 68}%)`;
      if (length < rect.width * 0.09) return move(0, 0);
      // 투척 각도를 15도 단위로 맞춰 손떨림으로 생기는 중복 전송을 줄인다.
      const unit = Math.PI / 12;
      const angle = Math.round(Math.atan2(dy, dx) / unit) * unit;
      move(Math.round(Math.cos(angle) * 1000) / 1000, Math.round(Math.sin(angle) * 1000) / 1000);
    }
    function end(e: PointerEvent) {
      if (pointer !== e.pointerId) return;
      pointer = null;
      keyboardMove();
    }
    function release(e: PointerEvent) {
      holds.delete(String(e.pointerId));
      defend();
    }
    function reset() {
      pointer = null;
      keys.clear();
      holds.clear();
      keyboardMove();
      defend();
    }
    base.addEventListener("pointerdown", e => {
      if (e.button !== 0 || pointer !== null) return;
      base.setPointerCapture(e.pointerId);
      pointer = e.pointerId;
      drag(e);
    }, { signal });
    base.addEventListener("pointermove", drag, { signal });
    guard.addEventListener("pointerdown", e => {
      if (e.button !== 0) return;
      guard.setPointerCapture(e.pointerId);
      holds.add(String(e.pointerId));
      defend();
    }, { signal });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      base.addEventListener(name, end, { signal });
      guard.addEventListener(name, release, { signal });
    }
    window.addEventListener("keydown", key, { signal });
    window.addEventListener("keyup", key, { signal });
    window.addEventListener("blur", reset, { signal });
    document.addEventListener("visibilitychange", reset, { signal });
    return () => { controller.abort(); reset(); };
  }, [playerId, captive]);

  return (
    <>
      <div className={css.pad} ref={pad} aria-hidden="true">
        {[0, 90, 180, 270].map(a => <ChevronUp key={a} style={{ transform: `rotate(${a}deg)` }} />)}
        <span ref={knob} />
      </div>
      <div className={css.actions}>
        <button type="button" ref={block} className={css.block} data-active={me?.blocking}
          aria-label="막기" aria-keyshortcuts="Shift" aria-pressed={!!me?.blocking} aria-disabled={captive || cool > 0}
          onKeyDown={e => { if (e.key === "Enter" && !e.repeat && !captive && !cool) onBlock?.(true); }}
          onKeyUp={e => { if (e.key === "Enter") onBlock?.(false); }}>
          <Shield /><span>{cool > 0 && !me?.blocking ? `${(cool / 1000).toFixed(1)}초` : "막기"}</span>
        </button>
        <button type="button" className={css.throw} disabled={captive} aria-keyshortcuts="Space"
          onPointerDown={e => { if (e.button === 0 && !captive) onDrop?.(); }}
          onClick={e => { if (e.detail === 0 && !captive) onDrop?.(); }}>
          <Droplet /><span>던지기</span>
        </button>
      </div>
    </>
  );
}

export function WaterArena({ frame, looks, playerId, onMove, onDrop, onBlock }: Props) {
  const me = frame?.players.find(p => p.id === playerId);
  return (
    <div className={css.host} role="group" aria-label={playerId ? "물풍선 배틀. 방향키로 이동, Space로 던지기, Shift로 막기" : "물풍선 배틀 관전"}>
      <div className={css.layout} data-playing={!!playerId}>
        {playerId && <Meters me={me} look={looks[playerId]} />}
        <div className={css.view}>
          {frame && <Pool frame={frame} looks={looks} playerId={playerId} me={me} />}
          {(!frame || (playerId && !me)) && <span className={css.message} role="status">경기장 연결 중…</span>}
          {me && me.trappedMs > 0 && <span className={css.message} role="status">물방울 감옥 · {Math.ceil(me.trappedMs / 1000)}초 후 부활</span>}
        </div>
        {playerId && <Controls playerId={playerId} me={me} onMove={onMove} onDrop={onDrop} onBlock={onBlock} />}
      </div>
    </div>
  );
}
