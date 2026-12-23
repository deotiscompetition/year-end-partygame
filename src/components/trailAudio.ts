export type TrailCue =
  | "jump" | "slide" | "land" | "pickup" | "boost" | "shield"
  | "block" | "hit" | "finish" | "zone" | "ready";

type Note = [
  voice: "round" | "arcade" | "bell" | "air",
  startMs: number, lengthMs: number, fromHz: number, toHz: number, level: number,
];

// 한 효과의 화음과 뒤따르는 음을 한 버퍼에 담아 음소거 시 함께 끊는다.
const notes: Record<TrailCue, Note[]> = {
  jump: [
    ["arcade", 0, 210, 310, 940, 0.13],
    ["round", 58, 160, 720, 1320, 0.045],
  ],
  slide: [
    ["air", 0, 330, 3000, 350, 0.17],
    ["round", 0, 245, 245, 95, 0.065],
  ],
  land: [
    ["round", 0, 115, 185, 64, 0.14],
    ["air", 4, 65, 1450, 380, 0.11],
  ],
  pickup: [
    ["bell", 0, 130, 988, 988, 0.095],
    ["bell", 66, 225, 1480, 1480, 0.10],
  ],
  boost: [
    ["air", 0, 410, 520, 4600, 0.15],
    ["arcade", 0, 350, 135, 680, 0.12],
    ["arcade", 82, 340, 270, 1360, 0.075],
  ],
  shield: [
    ["bell", 0, 510, 523, 523, 0.085],
    ["bell", 34, 480, 784, 784, 0.074],
    ["bell", 70, 490, 1047, 1047, 0.06],
  ],
  block: [
    ["air", 0, 65, 4300, 900, 0.11],
    ["bell", 0, 165, 1175, 1047, 0.105],
    ["round", 32, 240, 784, 784, 0.095],
  ],
  hit: [
    ["air", 0, 120, 2350, 220, 0.14],
    ["arcade", 0, 250, 228, 66, 0.13],
    ["arcade", 38, 210, 172, 57, 0.08],
  ],
  finish: [
    ["arcade", 0, 190, 523, 523, 0.115],
    ["arcade", 90, 190, 659, 659, 0.105],
    ["arcade", 180, 230, 880, 880, 0.105],
    ["bell", 325, 640, 1047, 1047, 0.095],
    ["round", 325, 620, 784, 784, 0.065],
    ["round", 325, 620, 523, 523, 0.07],
    ["bell", 435, 455, 1568, 1568, 0.048],
  ],
  zone: [
    ["round", 0, 340, 392, 392, 0.10],
    ["bell", 95, 400, 587, 587, 0.08],
    ["round", 185, 370, 740, 740, 0.062],
  ],
  ready: [
    ["arcade", 0, 95, 440, 440, 0.095],
    ["arcade", 105, 150, 660, 660, 0.10],
  ],
};

function synthesize(context: AudioContext, cue: TrailCue) {
  const score = notes[cue];
  const rate = context.sampleRate;
  const duration = Math.max(...score.map(([, at, length]) => at + length));
  const buffer = context.createBuffer(1, Math.ceil(rate * duration / 1000), rate);
  const samples = buffer.getChannelData(0);
  const radians = 2 * Math.PI / rate;
  for (const [voice, at, length, from, to, level] of score) {
    const offset = Math.floor(at * rate / 1000);
    const count = Math.floor(length * rate / 1000);
    const attack = rate * (voice === "air" ? 0.009 : 0.004);
    let phase = 0, noise = 0;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const frequency = from + (to - from) * t;
      const envelope = Math.min(1, i / attack) * (1 - t) ** 2;
      let wave: number;
      if (voice === "air") {
        // 짧은 저역 통과 잡음으로 마찰음과 바람 소리를 만든다.
        noise += Math.min(1, frequency * radians) * (Math.random() * 2 - 1 - noise);
        wave = noise * 1.6;
      } else {
        phase += frequency * radians;
        wave = Math.sin(phase);
        if (voice === "arcade") wave += 0.28 * Math.sin(phase * 3) + 0.1 * Math.sin(phase * 5);
        if (voice === "bell") wave += (1 - t) ** 3 * 0.36 * Math.sin(phase * 2.71);
      }
      samples[offset + i] += wave * envelope * level;
    }
  }
  // 여섯 효과가 동시에 겹쳐도 최대 진폭을 넘지 않도록 화음의 비율을 유지하며 낮춘다.
  let peak = 0;
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  if (peak > 0.15) {
    const gain = 0.15 / peak;
    for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  }
  return buffer;
}

export function createTrailAudio() {
  let context: AudioContext | undefined;
  let enabled = false;
  let disposed = false;
  let revision = 0;
  const buffers = new Map<TrailCue, AudioBuffer>();
  const playing = new Set<AudioBufferSourceNode>();

  async function enable(): Promise<boolean> {
    if (disposed || typeof window === "undefined") return false;
    const request = ++revision;
    try {
      if (!context || context.state === "closed") {
        const Audio = window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Audio) return false;
        context = new Audio();
      }
      if (context.state !== "running") await context.resume();
      // 이전 클릭의 resume이 늦게 끝나도 이후 음소거 또는 종료를 뒤집지 않는다.
      if (request !== revision) return false;
      enabled = context.state === "running";
      return enabled;
    } catch {
      if (request === revision) enabled = false;
      return false;
    }
  }

  function stop(source: AudioBufferSourceNode) {
    source.onended = null;
    source.disconnect();
    source.stop();
    playing.delete(source);
  }

  function play(cue: TrailCue) {
    if (!enabled || context?.state !== "running") return;
    let buffer = buffers.get(cue);
    if (!buffer) {
      buffer = synthesize(context, cue);
      buffers.set(cue, buffer);
    }
    if (playing.size >= 6) stop(playing.values().next().value!);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.onended = () => {
      playing.delete(source);
      source.disconnect();
    };
    source.start();
    playing.add(source);
  }

  function mute() {
    ++revision;
    enabled = false;
    // 재활성화와 suspend가 경합하지 않도록 재생 중인 소스만 즉시 제거한다.
    for (const source of playing) stop(source);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    mute();
    buffers.clear();
    if (context && context.state !== "closed") void context.close().catch(() => {});
    context = undefined;
  }

  return { enable, mute, play, dispose };
}
