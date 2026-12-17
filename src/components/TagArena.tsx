"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { Move } from "lucide-react";
import { decodeStyle } from "@/game/avatar";
import {
  WIDTH, HEIGHT, DEPTH, ORIGIN, courtMap, createScene, faceCanvas, fallbackCourt, fallbackRunner,
  sizeFor, type Look, type Runner,
} from "./TagScene";
import type { TagFrame } from "@/game/tag";

type Props = {
  frame: TagFrame | null;
  playerId?: string;
  looks?: Record<string, Look>;
  onMove?: (x: number, y: number) => void;
};

const IT = "#ff476a";
const ME = "#ffda54";

function drawOverlay(ctx: CanvasRenderingContext2D, runners: Runner[], playerId: string | undefined,
  unit: number, fallback: boolean, pulse: number) {
  const w = unit * WIDTH;
  const h = unit * HEIGHT;
  ctx.clearRect(0, 0, w, h);
  const font = Math.max(10, Math.round(unit * 0.49));
  ctx.font = `800 ${font}px Pretendard, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const labels: { x: number; y: number; half: number }[] = [];
  const labelH = font * 1.5;
  const size = sizeFor(runners.length);
  const ground = h / 2 + ORIGIN * unit;
  for (const r of runners) {
    const { x, y, player } = r;
    const px = w / 2 + x * unit;
    const py = ground + y * DEPTH * unit;
    const mine = player.id === playerId;
    if (fallback) {
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(unit * size, unit * size);
      fallbackRunner(ctx, r);
      ctx.restore();
    }
    if (mine || player.it) {
      ctx.beginPath();
      const held = r.style.item !== "none";
      const tall = r.style.hat !== "none" || r.style.suit === "bunny";
      const pad = pulse * 0.05;
      ctx.ellipse(px + (held ? 0.22 * size * unit : 0), py - (tall ? 1.05 : 0.92) * size * unit,
        (held ? 1.56 + pad : 1.22 + pad) * size * unit, (tall ? 1.86 + pad : 1.6 + pad) * size * unit,
        0, 0, 2 * Math.PI);
      ctx.strokeStyle = mine ? ME : IT;
      ctx.lineWidth = Math.max(2, unit * 0.12);
      ctx.stroke();
    }
  }
  // 이름표는 우선순위 순으로 위와 아래에 배치한다.
  for (let i = runners.length - 1; i >= 0; i--) {
    const { player, x, y } = runners[i];
    const mine = player.id === playerId;
    const title = (mine ? "나 · " : "") + (player.it ? "술래 · " : "") + player.name;
    const half = Math.min(ctx.measureText(title).width / 2 + font * 0.46, font * (mine || player.it ? 5 : 3.4), w / 2);
    const px = Math.max(half, Math.min(w - half, w / 2 + x * unit));
    const py = ground + y * DEPTH * unit;
    const { hat, suit } = runners[i].style;
    const ears = hat !== "none" || suit === "bunny" ? 3 : 2.5;
    const above = py - ears * size * unit - labelH / 2;
    const below = py + size * unit * (mine || player.it ? 0.82 : 0.52) + labelH / 2;
    const cost = (cy: number) => {
      if (cy < labelH / 2 || cy > h - labelH / 2) return 200;
      if (labels.some(l => Math.abs(px - l.x) < half + l.half + 1 && Math.abs(cy - l.y) < labelH + 1)) return 100;
      for (let j = runners.length - 1; j >= 0; j--) {
        const other = runners[j];
        if (other.player === player) continue;
        const dx = Math.abs(px - (w / 2 + other.x * unit));
        const dy = Math.abs(cy - (ground + (other.y * DEPTH - 1.05 * size) * unit));
        if (dx < half + 0.59 * size * unit && dy < labelH / 2 + 0.48 * size * unit) {
          return other.player.it || other.player.id === playerId ? 10 : 1;
        }
      }
      return 0;
    };
    const topCost = cost(above);
    const bottomCost = topCost ? cost(below) : 0;
    // 두 곳 모두 얼굴을 가릴 때는 내 이름과 술래만 남긴다.
    if (topCost && bottomCost && !mine && !player.it) continue;
    const cy = topCost <= bottomCost ? above : below;
    labels.push({ x: px, y: cy, half });
    ctx.fillStyle = player.it ? "#d7184b" : mine ? ME : "#060a20d9";
    ctx.beginPath();
    ctx.roundRect(px - half, cy - labelH / 2, half * 2, labelH, labelH / 3);
    ctx.fill();
    ctx.fillStyle = mine && !player.it ? "#151129" : "#fff";
    ctx.fillText(title, px, cy, half * 2 - font * 0.8);
  }
}

function mountArena(board: HTMLDivElement, read: () => Props, playing: boolean) {
  const [floor, canvas, overlay] = board.querySelectorAll("canvas");
  const map = courtMap();
  floor.hidden = true;
  const ctx = overlay.getContext("2d")!;
  let scene: ReturnType<typeof createScene> = null;
  function fallback() {
    canvas.hidden = true;
    floor.hidden = false;
    fallbackCourt(floor, map);
    scene?.dispose();
    scene = null;
  }
  canvas.hidden = false;
  try {
    scene = createScene(canvas, map);
    if (!scene) fallback();
  } catch {
    fallback();
  }
  canvas.addEventListener("webglcontextlost", fallback);
  let unit = 0;
  const host = board.parentElement!;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    unit = Math.min(w / WIDTH, h / HEIGHT);
    if (!unit) return;
    const spare = h - unit * HEIGHT;
    board.style.width = `${unit * WIDTH}px`;
    board.style.height = `${unit * HEIGHT}px`;
    const below = spare >= 102;
    const side = (w - unit * WIDTH) / 2;
    board.style.top = `${(spare - (playing && below ? Math.min(spare, 128) : 0)) / 2}px`;
    host.style.setProperty("--pad-x", below ? "50%" : `${Math.max(56, side / 2)}px`);
    host.style.setProperty("--pad-opacity", below || side >= 102 ? "0.65" : "0.2");
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    overlay.width = Math.round(unit * WIDTH * ratio);
    overlay.height = Math.round(unit * HEIGHT * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    scene?.resize(overlay.width, overlay.height);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let previous = new Map<string, Runner>();
  let lastFrame: TagFrame | null = null;
  let lastLooks: Props["looks"];
  let runners: Runner[] = [];
  let last = performance.now();
  let animation = 0;
  function tick(now: number) {
    const { frame, playerId, looks } = read();
    if (frame !== lastFrame || looks !== lastLooks) {
      lastLooks = looks;
      lastFrame = frame;
      const priority = (r: Runner) => r.player.id === playerId ? 2 : Number(r.player.it);
      runners = (frame?.players ?? []).map(player => {
        const r = previous.get(player.id);
        const look = looks?.[player.id];
        const avatar = look?.avatar ?? null;
        const base = look?.avatarBase;
        if (!r) return {
          player, x: player.x, y: player.y, lean: 0, step: 0,
          base, style: decodeStyle(base), avatar, face: faceCanvas(avatar),
        };
        if (r.avatar !== avatar) r.face = faceCanvas(avatar);
        r.avatar = avatar;
        if (r.base !== base) {
          r.base = base;
          r.style = decodeStyle(base);
        }
        r.player = player;
        return r;
      }).sort((a, b) => priority(a) - priority(b));
      previous = new Map(runners.map(r => [r.player.id, r]));
    }
    // 서버 프레임 사이만 보간하고 이동이나 술래 교대를 예측하지 않는다.
    const blend = 1 - Math.exp(-Math.max(0, now - last) / 65);
    last = now;
    for (const r of runners) {
      const dx = r.player.x - r.x;
      const dy = r.player.y - r.y;
      r.x += dx * blend;
      r.y += dy * blend;
      r.lean = reduced.matches ? 0 : Math.max(-0.23, Math.min(0.23, dx * 0.32));
      r.step = reduced.matches ? 0 : Math.min(1, Math.hypot(dx, dy) * 3) * Math.sin(now / 64);
    }
    if (unit) {
      scene?.draw(runners);
      drawOverlay(ctx, runners, playerId, unit, !scene, reduced.matches ? 0 : Math.sin(now / 165));
    }
    animation = requestAnimationFrame(tick);
  }
  animation = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(animation);
    observer.disconnect();
    canvas.removeEventListener("webglcontextlost", fallback);
    scene?.dispose();
  };
}

function bindControls(host: HTMLElement, pad: HTMLElement, move: NonNullable<Props["onMove"]>) {
  const stick = pad.firstElementChild as HTMLElement;
  const keys = new Set<string>();
  let drag: { id: number; x: number; y: number } | null = null;
  let timer: number | undefined;
  let lastSent = -Infinity;
  let moving = false;
  function steer(x: number, y: number) {
    const length = Math.max(1, Math.hypot(x, y));
    x /= length;
    y /= length;
    stick.style.transform = `translate(${x * 32}px,${y * 32}px)`;
    window.clearTimeout(timer);
    // 드래그 이벤트만 묶고, 손을 떼면 대기 중인 방향을 취소하고 즉시 멈춘다.
    if (!x && !y) {
      if (moving) move(0, 0);
      moving = false;
      return;
    }
    const send = () => {
      lastSent = performance.now();
      moving = true;
      move(x, y);
    };
    const delay = 50 - (performance.now() - lastSent);
    if (moving && delay > 0) timer = window.setTimeout(send, delay);
    else send();
  }
  function reset() {
    keys.clear();
    drag = null;
    pad.style.removeProperty("left");
    pad.style.removeProperty("top");
    pad.style.removeProperty("opacity");
    steer(0, 0);
  }
  function start(e: PointerEvent) {
    if (drag || e.button !== 0) return;
    const bounds = host.getBoundingClientRect();
    host.setPointerCapture(e.pointerId);
    reset();
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    pad.style.left = `${e.clientX - bounds.left}px`;
    pad.style.top = `${e.clientY - bounds.top}px`;
    pad.style.opacity = "0.85";
  }
  function slide(e: PointerEvent) {
    if (e.pointerId !== drag?.id) return;
    const x = e.clientX - drag.x;
    const y = e.clientY - drag.y;
    if (Math.hypot(x, y) < 4) steer(0, 0);
    else steer(x / 32, y / 32);
  }
  function end(e: PointerEvent) {
    if (e.pointerId === drag?.id) reset();
  }
  function key(e: KeyboardEvent) {
    if (drag || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    if (e.type === "keydown") {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.matches("input, textarea, select")))) return;
      e.preventDefault();
      if (e.repeat) return;
      keys.add(e.key);
    } else if (!keys.delete(e.key)) return;
    steer(Number(keys.has("ArrowRight")) - Number(keys.has("ArrowLeft")),
      Number(keys.has("ArrowDown")) - Number(keys.has("ArrowUp")));
  }
  const events = new AbortController();
  const { signal } = events;
  host.addEventListener("pointerdown", start, { signal });
  host.addEventListener("pointermove", slide, { signal });
  host.addEventListener("pointerup", end, { signal });
  host.addEventListener("pointercancel", end, { signal });
  host.addEventListener("lostpointercapture", end, { signal });
  window.addEventListener("keydown", key, { signal });
  window.addEventListener("keyup", key, { signal });
  window.addEventListener("blur", reset, { signal });
  document.addEventListener("visibilitychange", reset, { signal });
  return () => {
    events.abort();
    reset();
  };
}

export function TagArena(props: Props) {
  const board = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const { playerId, onMove, frame } = props;
  const playing = Boolean(playerId && onMove);
  useLayoutEffect(() => { latest.current = props; }, [props]);
  useEffect(() => mountArena(board.current!, () => latest.current, playing), [playing, playerId]);
  useEffect(() => {
    if (!playing || !pad.current) return;
    return bindControls(pad.current.parentElement!, pad.current, (x, y) => latest.current.onMove?.(x, y));
  }, [playing, playerId]);

  const it = frame?.players.find(p => p.it);
  return (
    <div
      className={`relative h-full w-full overflow-hidden select-none ${playing ? "touch-none cursor-grab active:cursor-grabbing" : ""}`}
      style={{ background: "radial-gradient(ellipse at center, #394197, #151738 70%, #0a1028)" }}
      role="group"
      aria-label={playing ? "술래잡기 경기장. 화면을 드래그하거나 방향키로 이동하세요." : "술래잡기 경기장"}
    >
      <div ref={board} aria-hidden className="pointer-events-none absolute left-1/2 -translate-x-1/2">
        <canvas width={1250} height={1075} className="absolute inset-0 h-full w-full" />
        <canvas className="absolute inset-0 h-full w-full" />
        <canvas className="absolute inset-0 h-full w-full" />
      </div>
      {playing && (
        <div ref={pad} aria-hidden className="pointer-events-none absolute top-[calc(100%-64px)] left-[var(--pad-x)] grid size-24 -translate-1/2 place-items-center rounded-full border-2 border-cyan-200/70 bg-cyan-300/10 opacity-[var(--pad-opacity)] shadow-[inset_0_0_22px_#22d3ee44]">
          <div className="grid size-10 place-items-center rounded-full border border-cyan-50 bg-cyan-300 text-slate-950 shadow-[0_0_16px_#22d3ee]">
            <Move size={22} />
          </div>
        </div>
      )}
      <span role="status" className={frame?.players.length ? "sr-only" : "absolute inset-0 grid place-items-center font-bold text-cyan-100"}>
        {!frame?.players.length ? "참가자 연결 중…" : it && `현재 술래 ${it.name}`}
      </span>
    </div>
  );
}
