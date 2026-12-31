"use client";

import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties } from "react";
import { Biohazard, ChevronUp, Flame, Layers, Sparkles, Trophy } from "lucide-react";
import type { TagLooks } from "@/game/protocol";
import type { SurvivalFrame } from "@/game/survival";
import { AvatarArt } from "./AvatarArt";
import css from "./SurvivalArena.module.css";

type Props = {
  frame: SurvivalFrame;
  looks: TagLooks;
  playerId?: string;
  onMove?: (x: number, y: number) => void;
};
type Runner = SurvivalFrame["players"][number];
const themes = {
  wall: { Icon: Layers, goal: "벽의 틈으로 이동" },
  lava: { Icon: Flame, goal: "금이 간 칸 피하기" },
  zombie: { Icon: Biohazard, goal: "감염자 피하기" },
};

// 칸마다 DOM 노드를 만들지 않고 같은 상태의 칸을 하나의 경로로 그린다.
function tiles(cells: number[], size: number) {
  return cells.map(c => `M${c % size} ${Math.floor(c / size)}h1v1h-1Z`).join("");
}

// 같은 차선의 현재 벽과 첫 예고 칸을 비교한다. 출발 직전에는 예고 세 줄만 있다.
function wallDirection({ danger, warning, size }: SurvivalFrame) {
  if (!warning.length) return "";
  const delta = danger.length ? warning[0] - danger[0] : warning[warning.length / 3] - warning[0];
  if (delta === 1) return "→";
  if (delta === -1) return "←";
  if (delta === size) return "↓";
  if (delta === -size) return "↑";
  return "";
}

function Field({ frame, warning, danger }: { frame: SurvivalFrame; warning: string; danger: string }) {
  const id = useId();
  const { size, survival } = frame;
  const lava = survival === "lava";
  const angle = { "→": 90, "↓": 180, "←": 270, "↑": 0, "": 0 }[wallDirection(frame)];
  const plate = { width: 1, height: 1, viewBox: "0 0 100 100", patternUnits: "userSpaceOnUse" } as const;
  return (
    <svg className={css.field} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        <pattern id={id + "base"} {...plate}>
          {lava ? <>
            <path fill="#201931" d="M2 18 16 3H85L98 15V85L86 99H16L2 84Z" />
            <path fill="#594458" d="M2 18 16 3H85L98 15V76L84 91H16L2 76Z" />
            <path fill="#413449" d="M6 24 20 10H82L96 24V75L83 90H17L6 74Z" />
            <path fill="#31263d" d="m5 45 19-7-8 8 14 10-18-6-7 9ZM68 72l9-7 6 8-7 3Z" />
          </> : survival === "wall" ? <>
            <rect x="1" y="1" width="98" height="98" rx="8" fill="#365b94" />
            <path fill="#456fac" d="M3 9Q3 3 9 3H91Q97 3 97 9V87L3 52Z" />
            <path fill="none" stroke="#82bcf7" strokeWidth="3" d="M5 19V6H19M81 94H94V81" />
          </> : <>
            <path fill="#19474a" stroke="#2e6866" strokeWidth="2" d="M0 0H100V100H0Z" />
            <path fill="#14383f" d="M0 100V65L65 0H100Z" opacity=".42" />
            <path stroke="#67b59a" strokeWidth="3" d="M50 44V56M44 50H56" />
          </>}
        </pattern>
        <pattern id={id + "warn"} {...plate}>
          {lava ? <>
            <rect x="2" y="3" width="96" height="94" rx="14" fill="#b34823" stroke="#ffb342" strokeWidth="4" />
            <path fill="#ffed84" d="M8 3 50 38 73 28 93 4 81 34 58 46 70 60 98 57 72 68 57 99 59 70 41 49 2 69 22 49 2 40 30 42Z" />
          </> : <>
            <rect width="100" height="100" fill="#ffa51d" />
            <path fill="#834519" d="M0 0H25L0 25ZM50 0H75L0 75V50ZM100 0V25L25 100H0ZM100 50V75L75 100H50Z" />
            <circle cx="50" cy="50" r="34" fill="#ffdf59" stroke="#412532" strokeWidth="5" />
            <path transform={`rotate(${angle} 50 50)`} stroke="#412532" fill="none" strokeWidth="10"
              strokeLinecap="round" strokeLinejoin="round" d="M32 46 50 30 68 46M50 32V70" />
          </>}
        </pattern>
        <pattern id={id + "hit"} {...plate}>
          {lava ? <>
            <rect width="100" height="100" fill="#ff4b0e" />
            <path fill="#ff9712" d="M0 16Q41 43 59 19T100 12V76Q64 52 40 77T0 89Z" />
            <path fill="none" stroke="#ffe955" strokeWidth="7" d="M0 22Q29 48 57 22T100 22M0 81Q22 99 46 77T100 81" />
            <circle cx="31" cy="63" r="10" fill="#ffe74d" /><circle cx="76" cy="41" r="6" fill="#fff8aa" />
          </> : <>
            <rect x="1" width="98" height="100" rx="8" fill="#901637" />
            <rect x="3" y="2" width="94" height="79" rx="7" fill="#f53150" stroke="#ffabb4" strokeWidth="5" />
            <path fill="#ac203d" d="M6 70 94 13V77H6Z" />
            <path fill="none" stroke="white" strokeWidth="9" d="M32 25 68 61M32 61 68 25" />
            <path stroke="#ff899c" strokeWidth="7" d="M12 91H88" />
          </>}
        </pattern>
      </defs>
      <rect width={size} height={size} fill={`url(#${id}base)`} />
      <path className={css.warning} d={warning} fill={`url(#${id}warn)`} />
      <path d={danger} fill={`url(#${id}hit)`} />
    </svg>
  );
}

function Character({ p, look, mine, size }: { p: Runner; look?: TagLooks[string]; mine: boolean; size: number }) {
  const node = useRef<HTMLDivElement>(null);
  const prev = useRef({ x: p.x, y: p.y });
  useLayoutEffect(() => {
    const el = node.current;
    if (el) el.dataset.running = String(prev.current.x !== p.x || prev.current.y !== p.y);
    prev.current = { x: p.x, y: p.y };
  }, [p]);
  return (
    <div className={css.runner} ref={node} data-mine={mine} data-infected={p.infected}
      data-stun={p.stunMs > 0} data-top={p.y < 1} data-edge={p.x < 1 ? "left" : p.x > size - 2 ? "right" : ""}
      style={{ transform: `translate3d(${p.x * 100}%,${p.y * 100}%,0)` }}>
      <AvatarArt motion="play" className={css.avatar} avatar={look?.avatar ?? null} base={look?.avatarBase} />
      <span className={css.name}>{mine ? "나" : p.name}</span>
      {p.stunMs > 0 ? <Sparkles className={css.badge} /> : p.infected && <Biohazard className={css.badge} />}
    </div>
  );
}

function Stick({ onMove }: Pick<Props, "onMove">) {
  const pad = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const send = useRef(onMove);
  useLayoutEffect(() => { send.current = onMove; }, [onMove]);
  useEffect(() => {
    const base = pad.current!, cap = knob.current!;
    const abort = new AbortController();
    const { signal } = abort;
    const keys = new Set<string>();
    let pointer: number | null = null;
    let lastX = 0, lastY = 0;
    function move(x: number, y: number) {
      if (x === lastX && y === lastY) return;
      lastX = x;
      lastY = y;
      cap.style.transform = `translate(${x * 65}%,${y * 65}%)`;
      base.dataset.active = String(!!(x || y));
      send.current?.(x, y);
    }
    function arrows() {
      const dx = Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft"));
      const dy = Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp"));
      const length = Math.max(1, Math.hypot(dx, dy));
      move(dx / length, dy / length);
    }
    function key(e: KeyboardEvent) {
      if (!e.key.startsWith("Arrow")) return;
      if (e.type === "keydown" && (e.ctrlKey || e.metaKey || e.altKey ||
        e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches("textarea,input,select")))) return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.type === "keydown") keys.add(e.key); else keys.delete(e.key);
      if (pointer === null) arrows();
    }
    function drag(e: PointerEvent) {
      if (pointer !== e.pointerId) return;
      const rect = base.getBoundingClientRect();
      const x = e.clientX - rect.left - rect.width / 2, y = e.clientY - rect.top - rect.height / 2;
      if (Math.hypot(x, y) < rect.width * .085) return move(0, 0);
      // 각도를 24방향으로 묶어 미세한 손 떨림에 의한 연속 전송을 줄인다.
      const step = Math.PI / 12;
      const angle = Math.round(Math.atan2(y, x) / step) * step;
      move(Math.round(Math.cos(angle) * 1000) / 1000, Math.round(Math.sin(angle) * 1000) / 1000);
    }
    function release(e: PointerEvent) {
      if (pointer !== e.pointerId) return;
      pointer = null;
      arrows();
    }
    function stop() {
      pointer = null;
      keys.clear();
      move(0, 0);
    }
    base.addEventListener("pointerdown", e => {
      if (pointer !== null || e.button !== 0) return;
      base.setPointerCapture(e.pointerId);
      pointer = e.pointerId;
      drag(e);
    }, { signal });
    base.addEventListener("pointermove", drag, { signal });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const)
      base.addEventListener(event, release, { signal });
    window.addEventListener("keydown", key, { signal });
    window.addEventListener("keyup", key, { signal });
    window.addEventListener("blur", stop, { signal });
    document.addEventListener("visibilitychange", stop, { signal });
    return () => { abort.abort(); stop(); };
  }, []);
  return (
    <div ref={pad} className={css.stick} role="group" aria-label="드래그 또는 방향키로 이동">
      {[0, 90, 180, 270].map(a => <ChevronUp key={a} style={{ transform: `rotate(${a}deg)` }} />)}
      <span ref={knob} />
    </div>
  );
}

export function SurvivalArena({ frame, looks, playerId, onMove }: Props) {
  const { survival, size, players, wave, nextMs } = frame;
  const { Icon, goal } = themes[survival];
  const me = players.find(p => p.id === playerId);
  const span = me ? Math.min(11, size * .78) : size;
  const follow = (pos: number) => Math.max(0, Math.min(size - span, pos + .5 - span / 2));
  const left = follow(me?.x ?? 0), top = follow(me?.y ?? 0);
  const warning = tiles(frame.warning, size), danger = tiles(frame.danger, size);
  const zombie = survival === "zombie";
  const healthy = players.filter(p => !p.infected).length;
  const threatened = me && (zombie
    ? !me.infected && players.some(p => p.infected && Math.hypot(p.x - me.x, p.y - me.y) < 3)
    : frame.warning.includes(Math.round(me.y) * size + Math.round(me.x)));
  const restarting = zombie && nextMs > 0;
  const status = restarting ? "전원 감염" : zombie ? `생존 ${healthy} · 감염 ${players.length - healthy}`
    : survival === "wall" ? `벽 ${frame.danger.length ? "이동" : "출발"} ${wallDirection(frame)}`
    : frame.danger.length ? "용암 분출" : "분출 예고";
  const countdown = nextMs > 0 && (survival !== "wall" || !frame.danger.length);
  return (
    <div className={css.host} data-theme={survival} role="group" aria-label={playerId ? goal : "전체 경기 관전"}>
      <div className={css.layout} data-play={!!playerId}>
        <div className={css.hud}>
          <span><Icon />웨이브 {wave}</span>
          <strong data-alert={threatened}>{status}
            {countdown && <b>{(Math.ceil(nextMs / 100) / 10).toFixed(1)}초</b>}
          </strong>
          {me ? <span><Trophy />{me.score}점</span> : <span>{players.length}명</span>}
        </div>
        <div className={css.stage}>
          <div className={css.screen} data-alert={threatened || !!me?.stunMs} aria-hidden>
            <div className={css.world} key={zombie ? wave : survival} style={{
              "--tile": `${100 / size}%`, width: `${100 * size / span}%`,
              transform: `translate3d(${-100 * left / size}%,${-100 * top / size}%,0)`,
            } as CSSProperties}>
              <Field frame={frame} warning={warning} danger={danger} />
              {players.map(p => p.x > left - 2 && p.x < left + span + 1 && p.y > top - 2 && p.y < top + span + 1 &&
                <Character key={p.id} p={p} mine={p === me} look={looks[p.id]} size={size} />)}
            </div>
          </div>
          {playerId && !me && <div className={css.wait} role="status">참가 대기 중…</div>}
        </div>
        {me && <div className={css.controls}>
          <div className={css.guide}>
            <svg className={css.radar} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="내 위치와 전체 지도">
              <path d={warning} fill="#ffbc31" /><path d={danger} fill="#ff473b" />
              {players.map(p => p !== me && <circle key={p.id} cx={p.x + .5} cy={p.y + .5}
                r={p.infected ? .44 : .29} fill={p.infected ? "#b4ff3a" : "#bfe5ff"} />)}
              <rect x={left} y={top} width={span} height={span} stroke="white" strokeWidth=".2" fill="#ffffff15" />
              <circle cx={me.x + .5} cy={me.y + .5} r=".64" fill="#fff152" stroke="#121525" strokeWidth=".2" />
            </svg>
            <strong role="status">{me.stunMs > 0 ? `기절 ${(Math.ceil(me.stunMs / 100) / 10).toFixed(1)}초`
              : players.length === 1 && frame.survival === "zombie" ? "혼자 연습 중"
              : restarting ? "새 웨이브 준비" : me.infected ? "생존자 감염시키기" : goal}</strong>
          </div>
          <Stick key={me.id} onMove={onMove} />
        </div>}
      </div>
    </div>
  );
}
