type Controls = {
  host: HTMLElement;
  stick: HTMLElement;
  trigger: HTMLElement;
  angle: number;
  move: (x: number, y: number) => void;
  aim: (angle: number, fire: boolean) => void;
};

export function bindBlaster({ host, stick, trigger, angle, move, aim }: Controls) {
  const abort = new AbortController();
  const { signal } = abort;
  const keys = new Set<string>();
  const drags = new Map<number, number>();
  const history: number[] = [];
  let finger: number | null = null, firing: number | null = null;
  let sx = 0, sy = 0, moving = false, aiming = false, shooting = false, dirty = false;
  let lastMove = -Infinity, lastAim = -Infinity;
  const pressed = (code: string) => Number(keys.has(code));

  function send() {
    const now = performance.now();
    while (history.length && now - history[0] >= 1000) history.shift();
    // 이동, 회전, 트리거를 서로 다른 손가락으로 해제할 수 있도록 세 자리를 남긴다.
    const x = sx + pressed("KeyD") - pressed("KeyA");
    const y = sy + pressed("KeyS") - pressed("KeyW");
    const active = !!(x || y);
    const fire = firing !== null || keys.has("Space");
    const rotating = drags.size > 0 || fire;
    if ((aiming && !rotating) || (shooting && !fire) ||
        (history.length < 32 && (fire !== shooting || (rotating && !aiming) || ((dirty || rotating) && now - lastAim >= 98)))) {
      aim(angle, fire);
      shooting = fire;
      aiming = rotating;
      dirty = false;
      lastAim = now;
      history.push(now);
    }
    if ((moving && !active) || (active && history.length < 32 && (!moving || now - lastMove >= 98))) {
      const length = Math.max(1, Math.hypot(x, y));
      const c = Math.cos(angle), s = Math.sin(angle);
      move((-s * x - c * y) / length || 0, (c * x - s * y) / length || 0);
      moving = active;
      lastMove = now;
      history.push(now);
    }
    if (trigger.dataset.active !== String(fire)) trigger.dataset.active = String(fire);
  }
  function key(event: KeyboardEvent) {
    if (!["KeyW", "KeyA", "KeyS", "KeyD", "Space"].includes(event.code)) return;
    if (event.type === "keydown" && (event.altKey || event.ctrlKey || event.metaKey ||
        event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.matches("input,select,textarea")))) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.type === "keydown") keys.add(event.code); else keys.delete(event.code);
    send();
  }
  function steer(e: PointerEvent) {
    if (finger === e.pointerId) {
      const box = stick.getBoundingClientRect();
      const dx = e.clientX - box.left - box.width / 2;
      const dy = e.clientY - box.top - box.height / 2;
      const len = Math.hypot(dx, dy);
      sx = len > box.width * .075 ? dx / len : 0;
      sy = len > box.width * .075 ? dy / len : 0;
      stick.style.setProperty("--x", sx * 68 + "%");
      stick.style.setProperty("--y", sy * 68 + "%");
    } else {
      const previous = drags.get(e.pointerId);
      if (previous === undefined) return;
      const dx = e.clientX - previous;
      drags.set(e.pointerId, e.clientX);
      const sensitivity = e.pointerType === "mouse" ? .005 : Math.PI / Math.min(420, host.clientWidth * .5);
      const next = angle + dx * sensitivity;
      angle = Math.atan2(Math.sin(next), Math.cos(next));
      dirty = true;
    }
    send();
  }
  function liftStick() {
    finger = null;
    sx = sy = 0;
    stick.style.removeProperty("--x");
    stick.style.removeProperty("--y");
  }
  function release(e: PointerEvent) {
    if (e.pointerId === finger) liftStick();
    if (e.pointerId === firing) firing = null;
    drags.delete(e.pointerId);
    send();
  }
  function stop() {
    liftStick();
    drags.clear();
    firing = null;
    keys.clear();
    send();
  }
  host.addEventListener("pointerdown", e => {
    if (e.button !== 0 || !(e.target instanceof Element)) return;
    if (stick.contains(e.target)) {
      if (finger !== null) return;
      finger = e.pointerId;
    } else {
      if (trigger.contains(e.target)) {
        if (firing !== null) return;
        firing = e.pointerId;
      }
      drags.set(e.pointerId, e.clientX);
    }
    e.preventDefault();
    host.setPointerCapture(e.pointerId);
    steer(e);
  }, { signal });
  host.addEventListener("pointermove", steer, { signal });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"] as const)
    host.addEventListener(event, release, { signal });
  window.addEventListener("keydown", key, { signal });
  window.addEventListener("keyup", key, { signal });
  window.addEventListener("blur", stop, { signal });
  document.addEventListener("visibilitychange", stop, { signal });
  const timer = window.setInterval(send, 20);
  return {
    get angle() { return angle; },
    get moving() { return moving; },
    dispose() { abort.abort(); clearInterval(timer); stop(); },
  };
}
