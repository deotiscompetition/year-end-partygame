// 실행: node scripts/test-room-capacity.mjs [--url=http://127.0.0.1:8939]
// 로컬 Worker에 매번 새 체험 방을 생성한다. 방 데이터는 서버의 체험 만료 정책으로 정리된다.
import test from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
// 로컬 Worker의 종료 응답을 기다리지 않고 실제 연결 단절을 재현한다.
import WebSocket from "next/dist/compiled/ws/index.js";
import { decodeArena } from "../src/game/arenaWire.ts";

const capacity = 50;
const games = ["blaster", "tap"];
const durations = { blaster: 30, tap: 5 };

// 테스트 러너가 실제 응답, 토큰, 접속 URL이나 네트워크 예외를 그대로 출력하지 않게 한다.
class CheckFailed extends Error {}
function check(ok, label) {
  if (!ok) throw new CheckFailed(label);
}

function localOrigin() {
  const [arg = "--url=http://127.0.0.1:8939", ...rest] = process.argv.slice(2);
  const match = /^--url=http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::(\d{1,5}))?\/?$/.exec(arg);
  check(match && !rest.length, "로컬 HTTP 주소만 --url 옵션으로 지정할 수 있습니다.");
  const port = Number(match[2] ?? 80);
  check(port > 0 && port <= 65535, "로컬 포트 범위 오류");
  return `http://${match[1] === "localhost" ? "127.0.0.1" : match[1]}:${port}`;
}

async function exercise(t) {
  const base = localOrigin();
  const makeKey = () => crypto.randomUUID().replaceAll("-", "").repeat(2);
  const creationKey = makeKey();
  const created = await fetch(base + "/api/rooms", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json", "user-agent": "local-capacity-" + crypto.randomUUID() },
    body: JSON.stringify({ free: true, mode: "solo", creationKey }),
  });
  check(created.status === 201, `로컬 체험 방 생성 실패 (HTTP ${created.status})`);
  const { code, adminToken, screenKey } = await created.json();
  check(typeof code === "string" && /^[A-Z2-9]{4}$/.test(code) && adminToken && screenKey, "방 생성 응답 오류");
  const recover = key => fetch(base + "/api/rooms/recover", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
    headers: { "content-type": "application/json" }, body: JSON.stringify({ creationKey: key }),
  });
  check((await recover(undefined)).status === 400, "개설 정보 없는 복구 거절 실패");
  check((await recover(makeKey())).status === 404, "다른 개설 정보로 복구 거절 실패");
  let restored;
  for (let i = 0; i < 5; i++) {
    const result = await recover(creationKey);
    if (result.ok) { restored = await result.json(); break; }
    await sleep(200);
  }
  check(restored?.code === code && restored.adminToken === adminToken, "기존 방 진행 권한 복구 실패");
  t.diagnostic("다른 개설 요청은 거절하고 원래 방과 진행 권한 복구 확인");
  const endpoint = base.replace(/^http:/, "ws:") + "/api/rooms/" + code + "/ws?arena=1";
  const entryCode = crypto.randomUUID().slice(0, 8);
  const connections = new Set();
  let failure;

  // 고정 대기 대신 마지막으로 수신한 상태를 확인한다. 연속 프레임은 누적하지 않는다.
  async function wait(label, ready, timeout = 12000) {
    const end = performance.now() + timeout;
    while (true) {
      check(!failure, failure);
      if (ready()) return;
      check(performance.now() < end, label + " 시간 초과");
      await sleep(20);
    }
  }

  async function connect(label, expectFull = false) {
    const socket = new WebSocket(endpoint, { followRedirects: false, handshakeTimeout: 10000 });
    connections.add(socket);
    const latest = Object.create(null);
    socket.onmessage = event => {
      try {
        const message = JSON.parse(event.data);
        if (message.t === "error" && !(expectFull && message.code === "ROOM_FULL")) {
          failure = label + " 서버 거절";
        }
        latest[message.t] = message;
      } catch {
        failure = label + " 메시지 해석 실패";
      }
    };
    socket.onerror = () => {
      if (connections.has(socket)) failure = label + " 연결 오류";
    };
    socket.onclose = () => {
      if (connections.has(socket)) failure = label + " 예기치 않은 연결 종료";
    };
    await wait(label + " 연결", () => socket.readyState === WebSocket.OPEN);
    return {
      latest,
      send(message) { socket.send(JSON.stringify(message)); },
      async disconnect() {
        connections.delete(socket);
        socket.terminate();
        await wait(label + " 연결 해제", () => socket.readyState === WebSocket.CLOSED);
      },
    };
  }
  t.after(() => {
    for (const socket of connections) socket.terminate();
    connections.clear();
  });

  const admin = await connect("관리자");
  const screen = await connect("전광판");
  const authenticate = () => admin.send({ t: "admin", token: adminToken });
  authenticate();
  screen.send({ t: "screen", key: screenKey });
  await wait("관리자·전광판 인증", () => admin.latest.admin && screen.latest.screenOk);
  admin.send({
    t: "setup", title: "로컬 정원 검증", mode: "solo", entryCode, teams: [],
    billboardLines: ["개인전", "정원", "검증"], billboardTicker: "로컬 테스트",
    gameIds: games, durations,
  });
  await wait("개인전 설정", () => [admin, screen].every(c => {
    const stage = c.latest.stage?.stage;
    return stage?.mode === "solo" && stage.phase === "lobby" && stage.entryCode === entryCode
      && stage.playerCount === 0 && games.every(id => stage.gameIds.includes(id));
  }));

  const players = [];
  const join = i => ({ t: "join", entryCode, teamId: "", name: "참가자", nickname: "선수" + i });
  for (let i = 1; i <= capacity; i += 10) {
    const batch = await Promise.all(Array.from({ length: 10 }, async (_, offset) => {
      const client = await connect("참가자");
      const request = join(i + offset);
      client.send(request);
      await wait("참가자 등록", () => client.latest.joined);
      const { token, personal } = client.latest.joined;
      check(token && personal?.playerId && personal.nickname === request.nickname, "등록 정보 불일치");
      return { client, token, id: personal.playerId, nickname: request.nickname };
    }));
    players.push(...batch);
  }
  const ids = new Set(players.map(p => p.id));
  check(ids.size === capacity && new Set(players.map(p => p.token)).size === capacity, "중복 참가자 등록");

  // 로비에서는 관리자 명단이 매 접속마다 발행되지 않으므로 인증 응답으로 새 명단을 확인한다.
  async function roster(online) {
    delete admin.latest.admin;
    let next = 0;
    await wait("정원 및 접속자 수 확인", () => {
      const list = admin.latest.admin?.players;
      if (list?.length === capacity && list.filter(p => p.online).length === online) {
        check(players.every(p => list.some(q => q.id === p.id && q.nickname === p.nickname)), "정원 명단 불일치");
        return true;
      }
      if (performance.now() >= next) {
        authenticate();
        next = performance.now() + 300;
      }
      return false;
    });
  }
  async function rejectExtra() {
    const extra = await connect("정원 초과 참가자", true);
    extra.send(join(capacity + 1));
    await wait("51번째 등록 응답", () => extra.latest.error || extra.latest.joined);
    check(!extra.latest.joined && extra.latest.error?.code === "ROOM_FULL", "51번째 등록 거절 실패");
    await extra.disconnect();
  }
  await roster(capacity);
  await rejectExtra();
  t.diagnostic("개인전 50명 등록, 51번째 ROOM_FULL 확인");

  const first = players[0];
  await first.client.disconnect();
  await roster(capacity - 1);
  check(admin.latest.admin.players.some(p => p.id === first.id && !p.online), "연결 해제 대상 불일치");
  await rejectExtra();
  first.client = await connect("정원 재접속");
  first.client.send({ t: "resume", token: first.token });
  await wait("정원 재접속", () => first.client.latest.personal);
  const resumed = first.client.latest.personal.personal;
  check(resumed.playerId === first.id && resumed.nickname === first.nickname
    && resumed.playerCount === capacity && !first.client.latest.joined, "기존 참가자 복원 실패");
  await roster(capacity);
  t.diagnostic("49명 접속 중에도 신규 등록 거절, 기존 참가자 재접속 후 50명 확인");

  const audience = [admin, screen, ...players.map(p => p.client)];
  async function phase(name, gameId, command) {
    if (command) admin.send(command);
    await wait(name, () => audience.every(c => {
      const stage = c.latest.stage?.stage;
      return stage?.phase === name && stage.gameId === gameId && stage.mode === "solo"
        && stage.playerCount === capacity;
    }), 20000);
    return admin.latest.stage.stage;
  }

  for (const [index, gameId] of games.entries()) {
    await phase("select", null, { t: "openSelect" });
    const rules = await phase("rules", gameId, { t: "pick", gameId });
    check(rules.played.length === index && rules.top.length === 0 && rules.startedAt === null,
      "게임 전환 시 이전 기록 보존 또는 새 라운드 초기화 오류");
    await phase("countdown", gameId, { t: "start" });
    const playing = await phase("playing", gameId);
    check(playing.startedAt > 0 && playing.phaseEndsAt - playing.startedAt === durations[gameId] * 1000,
      "게임 시작 시각 또는 제한 시간 오류");
    if (gameId === "blaster") {
      await wait("전광판·참가자 실시간 프레임", () => screen.latest.arena1?.startedAt === playing.startedAt
        && players.every(p => p.client.latest.arena1?.startedAt === playing.startedAt));
      const { frame } = decodeArena(screen.latest.arena1);
      check(frame.blaster && frame.players.length === capacity && new Set(frame.players.map(p => p.id)).size === capacity
        && frame.players.every(p => ids.has(p.id)), "실시간 게임 참가자 명단 불일치");
      admin.send({ t: "endGame" });
    } else {
      for (const p of players) p.client.send({
        t: "input", inputs: [{ at: Date.now(), input: { type: "count", n: p === first ? 2 : 1 } }],
      });
    }
    const result = await phase("result", gameId);
    await wait("라운드별 결과 수신", () => admin.latest.admin.rounds.length === index + 1
      && players.every(p => p.client.latest.personal?.personal.ranked === capacity
        && p.client.latest.personal.personal.run?.played));
    const round = admin.latest.admin.rounds[index];
    check(round.gameId === gameId && round.total === capacity && round.participants === capacity
      && result.played.length === index + 1 && result.played[index].gameId === gameId,
      "라운드 참여 인원 또는 기록 오류");
    if (gameId === "tap") {
      check(round.endedAt >= playing.phaseEndsAt, "제한 시간 전 자동 종료");
      check(first.client.latest.personal.personal.rank === 1, "재접속 참가자 순위 오류");
      check(players.every(p => p.client.latest.personal.personal.run.value === (p === first ? 2 : 1)),
        "참가자별 입력 반영 오류");
    }
    t.diagnostic(gameId === "blaster" ? "첫 게임 50명 실시간 시작·관리자 종료 확인" : "다음 게임 전환·50명 채점·자동 종료 확인");
  }
  const final = await phase("final", null, { t: "finish" });
  check(final.played.length === games.length, "최종 기록 누락");
  await roster(capacity);
}

test("로컬 개인전 정원, 재접속 및 게임 전환", { timeout: 120000 }, async t => {
  try {
    await exercise(t);
  } catch (error) {
    if (error instanceof CheckFailed) throw error;
    throw new CheckFailed("로컬 Worker 연결 또는 응답 처리 실패");
  }
});
