"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { Move } from "lucide-react";
import { decodeStyle } from "@/game/avatar";
import {
  WIDTH, HEIGHT, DEPTH, ORIGIN, createScene, faceCanvas, fallbackCourt, fallbackRunner,
  sizeFor, type Look, type Runner,
} from "./TagScene";
import { tagDestination, tagSpeed, TAG_EDGE, type TagFrame } from "@/game/tag";
import { areaAt, courtMap, drawLocator } from "./TagMap";
import { drawFieldItems, drawPlayerEffects } from "./TagEffects";

type Props = {
  frame: TagFrame | null;
  playerId?: string;
  looks?: Record<string, Look>;
  onMove?: (x: number, y: number) => void;
};

const IT = "#ff476a";
const ME = "#ffda54";
const tallHoods = new Set(["bunny", "deer", "fox", "shark", "dragon"]);

function drawOverlay(ctx: CanvasRenderingContext2D, runners: Runner[], playerId: string | undefined,
  unit: number, fallback: boolean, pulse: number) {
  const w = unit * WIDTH;
  const h = unit * HEIGHT;

  const font = Math.max(10, Math.round(unit * (playerId ? 0.49 : 0.4)));
  ctx.font = `800 ${font}px Pretendard, system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const labels: { x: number; y: number; half: number }[] = [];
  const labelH = font * 1.5;
  const size = sizeFor(runners.length, !!playerId);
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
      const tall = r.style.hat !== "none" || tallHoods.has(r.style.suit);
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
    const title = (player.freezeMs ? "⚡ " : player.dashMs > 3850 ? "🏃 " : "") + (mine ? "나 · " : "") + (player.it ? "술래 · " : "") + player.name;
    const half = Math.min(ctx.measureText(title).width / 2 + font * 0.46, font * (mine || player.it ? 5 : 3.4), w / 2);
    const px = Math.max(half, Math.min(w - half, w / 2 + x * unit));
    const py = ground + y * DEPTH * unit;
    const { hat, suit } = runners[i].style;
    const ears = hat !== "none" || tallHoods.has(suit) ? 3 : 2.5;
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

const FRAME_MS = 80;
type MotionRunner = Runner & { remaining:number; cx:number; cy:number; gait:number; wasRunning:boolean };

function mountArena(board: HTMLDivElement, read: () => Props, playing: boolean, input: {x:number;y:number}) {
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
  let crop = 0;
  const host = board.parentElement!;
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = host;
    unit = playing && h > w ? Math.min(w * 1.55 / WIDTH, Math.max(h*0.7, h - 116) / HEIGHT) : Math.min(w / WIDTH, h / HEIGHT);
    if (!unit) return;
    crop = Math.max(0, (WIDTH - w / unit) / 2);
    const spare = h - unit * HEIGHT;
    board.style.width = `${unit * WIDTH}px`;
    board.style.height = `${unit * HEIGHT}px`;
    const below = spare >= 102;
    const side = (w - unit * WIDTH) / 2;
    board.style.top = `${(spare - (playing && below ? Math.min(spare, 128) : 0)) / 2}px`;
    host.style.setProperty("--pad-x", below ? "20%" : `${Math.max(56, side / 2)}px`);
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
  let previous = new Map<string, MotionRunner>();
  let lastFrame: TagFrame | null = null;
  let lastLooks: Props["looks"];
  let received = 0;
  let runners: MotionRunner[] = [];
  const visible: Runner[] = [];
  let last = performance.now();
  let animation = 0;
  let focus: {x:number;y:number} | undefined;
  function tick(now: number) {
    const { frame, playerId, looks } = read();
    const fresh = frame !== lastFrame;
    if (fresh) received = now;
    if (fresh || looks !== lastLooks) {
      lastLooks = looks;
      lastFrame = frame;
      const priority = (r: Runner) => r.player.id === playerId ? 2 : Number(r.player.it);
      runners = (frame?.players ?? []).map(player => {
        const r = previous.get(player.id);
        const look = looks?.[player.id];
        const avatar = look?.avatar ?? null;
        const base = look?.avatarBase;
        if (!r) return {
          player, x: player.x, y: player.y, wasRunning:false, remaining:0, cx:0, cy:0, gait:0, yaw:0, lean: 0, step: 0, stride: 0, prints: [],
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
    const dt = Math.min(100, Math.max(1, now - last));
    last = now;
    for (const r of runners) {
      const p = r.player;
      const local = p.id === playerId;
      const mx = local ? input.x : 0, my = local ? input.y : 0;
      const running = !!(mx || my);
      const speed = tagSpeed(p.it, p.speedMs > 0, p.slowMs > 0) * (p.dashMs > 3850 ? 1.9 : 1);
      const gap = Math.hypot(p.x - r.x, p.y - r.y);
      const reset = gap > 5 || !!p.freezeMs || now - received > 320;
      const stopped = r.wasRunning && !running;
      r.wasRunning = running;
      // 손을 놓은 순간에는 직전 패킷으로 되감지 않고 다음 좌표부터 정지 오차를 보정한다.
      if (stopped) {
        r.remaining = 0;
      } else if (fresh) {
        // 서버 좌표와 오차를 프레임 전체에 나눠 반영해 매 패킷마다 속도가 출렁이지 않게 한다.
        r.remaining = FRAME_MS;
        r.cx = p.x - r.x;
        r.cy = p.y - r.y;
      }
      const slice = Math.min(dt, r.remaining);
      const correct = local && running ? 0.32 : 1;
      // 지연 중 계속 달려 나가지 않도록 다음 패킷을 기다리는 동안만 짧게 예측한다.
      const lead = Math.min(dt, Math.max(0, 145 - (now - received - dt)));
      const distance = speed * lead / 1000;
      let to: {x:number;y:number} = r;
      if (reset || (!running && slice > 0 && slice === r.remaining)) to = p;
      else if (running || slice > 0) {
        to = tagDestination(r,
          mx * distance + r.cx * slice / FRAME_MS * correct,
          my * distance + r.cy * slice / FRAME_MS * correct, frame?.walls ?? []);
      }
      r.remaining -= slice;
      const dx = to.x - r.x, dy = to.y - r.y;
      r.x = to.x;
      r.y = to.y;
      const travel = reset ? 0 : Math.hypot(dx, dy);
      if (!reset && (local ? running : travel > 0.001)) {
        const angle = local ? Math.atan2(mx, my) : Math.atan2(dx, dy);
        const delta = angle - r.yaw;
        r.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (reduced.matches ? 1 : 1-Math.exp(-dt/37));
      }
      const pace = reduced.matches || reset || (local && !running) ? 0 : Math.min(1, travel * 220 / dt);
      r.gait += (pace - r.gait) * (reset || reduced.matches ? 1 : 1-Math.exp(-dt/44));
      r.lean = Math.sin(r.yaw) * r.gait * 0.12;
      const stride = r.stride;
      r.stride += Math.min(travel * 2.05, dt * 0.022);
      r.step = r.gait * Math.sin(r.stride);
      if (r.gait > 0.35 && Math.floor(stride / Math.PI) !== Math.floor(r.stride / Math.PI)) {
        const angle = Math.atan2(dy, dx);
        const foot = Math.cos(r.stride) > 0 ? 0.3 : -0.3;
        r.prints.push({x:r.x - Math.sin(angle)*foot, y:r.y + Math.cos(angle)*foot, angle, at:now});
      }
      while (r.prints.length && now-r.prints[0].at > 640) r.prints.shift();
    }
    if (unit > 0) {
      const me = runners.find(r => r.player.id === playerId);
      if (playing && !me) {
        board.style.visibility = "hidden";
        animation = requestAnimationFrame(tick);
        return;
      }
      board.style.visibility = "visible";
      // 개인 카메라는 화면 비율에 따라 약 17~27m, 관전 카메라는 160m 전체를 담는다.
      const scale = me ? 0.94 : 10 / TAG_EDGE;
      const zoom = scale * TAG_EDGE / 10;
      const center = (v:number, padding=0) => {
        const edge = 10 * (zoom-1) + padding;
        return Math.max(-edge, Math.min(edge, v * scale));
      };
      if (!focus) focus = {x:center(me?.x ?? 0, crop),y:center(me?.y ?? 0)};
      const follow = reduced.matches ? 1 : 1 - Math.exp(-dt / 62);
      focus.x += (center(me?.x ?? 0, crop) - focus.x) * follow;
      focus.y += (center(me?.y ?? 0) - focus.y) * follow;
      const {x, y} = focus;
      // 기존 표시 범위와 순서는 유지하고 매 프레임의 배열과 투영 객체를 재사용한다.
      let count = 0;
      for (const r of runners) {
        const px = r.x * scale - x, py = r.y * scale - y;
        if (Math.abs(px) >= WIDTH/2-crop+2 || Math.abs(py) >= HEIGHT/(2*DEPTH)+3) continue;
        const view = visible[count] ??= { ...r };
        view.x = px;
        view.y = py;
        view.player = r.player;
        view.yaw = r.yaw;
        view.lean = r.lean;
        view.gait = r.gait;
        view.step = r.step;
        view.stride = r.stride;
        view.prints = r.prints;
        view.base = r.base;
        view.style = r.style;
        view.avatar = r.avatar;
        view.face = r.face;
        count++;
      }
      visible.length = count;
      scene?.draw(visible, zoom, x, y);
      if (!scene) floor.style.transform = `translate(${-x * unit}px, ${(-y * DEPTH + ORIGIN * (1-zoom))*unit}px) scale(${zoom})`;
      ctx.clearRect(0, 0, unit*WIDTH, unit*HEIGHT);
      if (frame) drawFieldItems(ctx,frame,{unit,x,y,scale,now:reduced.matches ? 0 : now,playing});
      for (const r of visible) for (const p of r.prints) {
        ctx.save();
        ctx.translate((WIDTH/2 + p.x*scale - x)*unit, (HEIGHT/2 + ORIGIN + (p.y*scale-y)*DEPTH)*unit);
        ctx.rotate(p.angle);
        ctx.globalAlpha = Math.max(0, 1-(now-p.at)/640);
        ctx.fillStyle = r.player.it ? "#ff466d" : "#8efaff";
        ctx.beginPath();
        ctx.ellipse(0,0,unit*0.21,unit*0.12,0,0,Math.PI*2);
        ctx.fill();
        ctx.restore();
      }
      drawOverlay(ctx, visible, playerId, unit, !scene, reduced.matches ? 0 : Math.sin(now / 165));
      drawPlayerEffects(ctx,visible,unit,reduced.matches ? 0 : now,!!playerId);
      if (me) {
        ctx.save();
        const side = Math.min(78,Math.max(46,unit*2.8));
        const nearCorner = (WIDTH/2+me.x*scale-x-crop)*unit < 135 && (HEIGHT/2+ORIGIN+(me.y*scale-y)*DEPTH)*unit < side+125;
        ctx.translate(nearCorner ? (WIDTH-crop)*unit-120 : crop*unit+6,6);
        drawLocator(ctx,me.x,me.y,side);
        ctx.restore();
        if (me.player.dashMs > 3850 && !reduced.matches) {
          ctx.save();
          ctx.translate(unit*WIDTH/2,unit*HEIGHT/2);
          ctx.strokeStyle="#fff499b0";
          ctx.lineWidth=unit*.09;
          for (let i=0;i<32;i++) {
            ctx.rotate(Math.PI/16);
            ctx.beginPath();
            ctx.moveTo((6+Math.sin(i*7+now/48))*unit,0);
            ctx.lineTo(15*unit,0);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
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
  let lastX = 0, lastY = 0;
  let sector: number | undefined;
  function steer(x: number, y: number) {
    const length = Math.max(1, Math.hypot(x, y));
    x /= length;
    y /= length;
    if (x === lastX && y === lastY) return;
    lastX = x;
    lastY = y;
    stick.style.transform = `translate(${x * 32}px,${y * 32}px)`;
    move(x,y);
  }
  function reset() {
    sector = undefined;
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
    const radius = Math.hypot(x,y);
    if (radius < (sector === undefined ? 9 : 5)) {
      sector = undefined;
      steer(0,0);
      return;
    }
    // 방향 경계에서 작은 손떨림으로 직진과 대각선이 반복되지 않게 한다.
    const angle = Math.atan2(y,x);
    if (sector !== undefined) {
      const delta = angle - sector;
      if (Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta))) < Math.PI / 6) return;
    }
    sector = Math.round(angle / (Math.PI/4)) * (Math.PI/4);
    steer(Math.round(Math.cos(sector)), Math.round(Math.sin(sector)));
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
  const direction = useRef({x:0,y:0});
  const { playerId, onMove, frame } = props;
  const playing = Boolean(playerId && onMove);
  useLayoutEffect(() => { latest.current = props; }, [props]);
  useEffect(() => mountArena(board.current!, () => latest.current, playing, direction.current), [playing, playerId]);
  useEffect(() => {
    if (!playing || !pad.current) return;
    return bindControls(pad.current.parentElement!, pad.current, (x, y) => {
      direction.current.x = x;
      direction.current.y = y;
      latest.current.onMove?.(x, y);
    });
  }, [playing, playerId]);

  const it = frame?.players.find(p => p.it);
  const self = frame?.players.find(p=>p.id===playerId);
  return (
    <div
      className={`relative h-full w-full overflow-hidden select-none ${playing ? "touch-none cursor-grab active:cursor-grabbing" : ""}`}
      style={{ background: "radial-gradient(ellipse at center, #394197, #151738 70%, #0a1028)" }}
      role="group"
      data-zone={self ? areaAt(self.x,self.y).id : undefined}
      aria-label={playing ? "술래잡기 경기장. 화면을 드래그하거나 방향키로 이동하세요." : "술래잡기 경기장"}
    >
      <div ref={board} aria-hidden className="pointer-events-none absolute left-1/2 -translate-x-1/2 overflow-hidden">
        <canvas width={2000} height={1720} className="absolute inset-0 h-full w-full" />
        <canvas className="absolute inset-0 h-full w-full" />
        <canvas className="absolute inset-0 h-full w-full" />
      </div>
      {playing && (
        <div ref={pad} aria-hidden className="pointer-events-none absolute top-[calc(100%-64px)] left-[var(--pad-x)] grid size-24 -translate-1/2 place-items-center rounded-full border-2 border-cyan-200/70 bg-cyan-300/10 opacity-[var(--pad-opacity)] shadow-[inset_0_0_22px_#22d3ee44]">
          <div className="grid size-10 transition-transform duration-75 motion-reduce:transition-none place-items-center rounded-full border border-cyan-50 bg-cyan-300 text-slate-950 shadow-[0_0_16px_#22d3ee]">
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
