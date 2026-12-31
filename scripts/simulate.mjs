// 로컬 Worker 전용 회귀 테스트. LOCAL_ADMIN_PASSWORD 환경 변수에 로컬 개발용 관리자 비밀번호를 설정합니다.
// pnpm simulate --players=40 --teams=5 --url=http://127.0.0.1:8797 [--games=paint,territory,garden,fruit,pipes]
import WebSocket from "next/dist/compiled/ws/index.js";
import { BLANK_AVATAR, decodeStyle, encodeStyle, isAvatarBase, outfitKey, styleColor, OUTFITS, STYLE_LABELS } from "../src/game/avatar.ts";
import { deepStrictEqual } from "node:assert";
import { TAG_EDGE } from "../src/game/tag.ts";
import { readFileSync } from "node:fs";
import { isArena, isFieldGame, memoryPattern, question, reflexDelay, RHYTHM_LANES, rhythmChart, secretNumber, typingSentences } from "../src/game/engine.ts";

const options = Object.fromEntries(process.argv.slice(2).filter(arg => arg.startsWith("--")).map(arg => {
  const split = arg.indexOf("=");
  return split === -1 ? [arg.slice(2), "true"] : [arg.slice(2, split), arg.slice(split + 1)];
}));

// 경로, 인증 정보, DNS 별칭은 받지 않고 HTTP·WebSocket 리다이렉트도 따라가지 않는다.
const local = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::(\d{1,5}))?\/?$/.exec(options.url ?? "http://127.0.0.1:8797");
const port = Number(local?.[2] ?? 80);
if (!local || port < 1 || port > 65535) throw new Error("로컬 Worker의 HTTP 주소만 허용됩니다.");
const base = `http://${local[1] === "localhost" ? "127.0.0.1" : local[1]}:${port}`;
const password = process.env.LOCAL_ADMIN_PASSWORD ?? options.password;
if (!password) throw new Error("로컬 전용 LOCAL_ADMIN_PASSWORD를 설정해 주세요.");
const invalidPassword = crypto.randomUUID();
const entryCode = crypto.randomUUID().slice(0, 7);
const playerCount = Number(options.players ?? 40);
const solo = options.mode === "solo";
const teamCount = solo ? 0 : Number(options.teams ?? Math.min(5, playerCount));
if (!Number.isInteger(playerCount) || playerCount < 1 || playerCount > (solo ? 50 : 500)) throw new Error("참가자 수를 확인해 주세요.");
if (!solo && (!Number.isInteger(teamCount) || teamCount < 1 || teamCount > 30)) throw new Error("조 수를 확인해 주세요.");
const catalog = JSON.parse(readFileSync(new URL("../src/content/games.json", import.meta.url), "utf8"));
const wanted = options.games?.split(",");
const games = catalog.games.filter(game => (solo || !isArena(game.kind)) && (!wanted || wanted.includes(game.id)));
if (!games.length) throw new Error("선택 가능한 게임이 없습니다. 술래잡기는 --mode=solo 전용입니다.");
const roomCode = /^[A-Z2-9]{4}$/;
const localSocket = code => new WebSocket(`${base.replace(/^http/, "ws")}/api/rooms/${code}/ws`, {
  followRedirects: false, handshakeTimeout: 8000,
});
async function localPost(path, data) {
  try {
    return await fetch(base + path, {
      method: "POST", redirect: "error", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
    });
  } catch {
    throw new Error("로컬 Worker 요청 실패. 주소와 서버 상태를 확인해 주세요.");
  }
}

function readMessage(event) {
  try { return JSON.parse(event.data); }
  catch { throw new Error("로컬 Worker의 메시지 형식 오류"); }
}

function connect(code, onMessage) {
  return new Promise((resolve, reject) => {
    const socket = localSocket(code);
    socket.onopen = () => resolve(socket);
    socket.onerror = () => reject(new Error("socket failed"));
    socket.onmessage = event => onMessage(readMessage(event));
  });
}
const send = (socket, message) => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify(message));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const assert = (ok, message) => { if (!ok) throw new Error(message); };

// 항목별로 모든 선택지를 한 번씩 넣고 다른 항목과 섞여도 원래 설정을 복원하는지 확인합니다.
deepStrictEqual(Object.keys(STYLE_LABELS), ["suit", "clothes", "hat", "color", "item"]);
deepStrictEqual(Object.keys(STYLE_LABELS.suit), Object.keys(OUTFITS));
const costume = { suit: "dragon", clothes: "raincoat", hat: "pilot", color: "teal", item: "lantern" };
for (const [group, labels] of Object.entries(STYLE_LABELS)) {
  assert(Object.keys(labels).length === 20, `${group} 선택지 수 오류`);
  for (const [id, label] of Object.entries(labels)) {
    const style = { ...costume, [group]: id };
    const base = encodeStyle(style);
    assert(/[가-힣]/.test(label) && isAvatarBase(base) && outfitKey(base) === style.suit, `${group}의 ${id} 저장 오류`);
    assert(/^#[0-9a-f]{6}$/i.test(styleColor(style)), `${id} 색상 오류`);
    deepStrictEqual(decodeStyle(base), style);
  }
}
const legacyBase = "dino:overalls:crown:purple:icecream";
deepStrictEqual(decodeStyle(legacyBase), { suit: "dino", clothes: "overalls", hat: "crown", color: "purple", item: "icecream" });
assert(encodeStyle(decodeStyle(legacyBase)) === legacyBase, "기존 복합 캐릭터 호환 실패");

const created = await localPost("/api/rooms", { password, mode: solo ? "solo" : "team" });
assert(created.status === 201, `방 생성 실패: ${created.status}`);
const { code, adminToken, screenKey, createdAt, expiresAt } = await created.json();
assert(roomCode.test(code) && adminToken && screenKey, "방 생성 응답 오류");
assert(expiresAt - createdAt === 600000, "일반 방 10분 제한");
console.log(`로컬 테스트 · 참가자 ${playerCount}명 · ${solo ? "개인전" : `${teamCount}개 조`}`);

// --idle-wait=초: 아무 활동 없이 기다리면 방이 스스로 닫히는지 봅니다(일반 방 기준 605초 권장).
if (options["idle-wait"]) {
  const received = [];
  const watcher = await connect(code, message => received.push(message));
  send(watcher, { t: "admin", token: adminToken });
  await sleep(Number(options["idle-wait"]) * 1000);
  assert(received.some(message => message.t === "error" && message.code === "CLOSED"), "미사용 방이 닫히지 않음");
  assert(watcher.readyState !== WebSocket.OPEN, "닫힌 뒤에도 연결이 유지됨");
  const rooms = (await (await localPost("/api/dashboard", { password })).json()).rooms;
  assert(!rooms.some(room => room.code === code), "닫힌 방이 대시보드에 남음");
  console.log("통과: 미사용 방 자동 종료");
  process.exit(0);
}

const rejected = await localPost("/api/rooms", { password: invalidPassword });
assert(rejected.status === 401, "잘못된 비밀번호가 통과됨");

let stage = null;
let adminInfo = null;
const waiters = [];
const notify = () => { for (const waiter of [...waiters]) if (waiter.test()) { waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve(); } };
const until = (test, label, ms = 130000) => new Promise((resolve, reject) => {
  if (test()) return resolve();
  const waiter = { test, resolve };
  waiters.push(waiter);
  setTimeout(() => reject(new Error(`시간 초과: ${label} (현재 ${stage?.phase})`)), ms);
});
let stageBytes = 0;
const admin = await connect(code, message => {
  if (message.t === "stage") { stage = message.stage; stageBytes = JSON.stringify(message).length; notify(); }
  if (message.t === "admin") { adminInfo = message; notify(); }
});
send(admin, { t: "admin", token: adminToken });
await until(() => stage && adminInfo, "관리자 연결");
assert(adminInfo.screenKey === screenKey, "화면 키 불일치");
assert(stage.mode === (solo ? "solo" : "team"), "방 생성 진행 방식이 저장되지 않음");

// 입장 코드 전에는 들어올 수 없어야 합니다.
const probeMessages = [];
const probe = await connect(code, message => probeMessages.push(message));
send(probe, { t: "enter", entryCode });
await sleep(300);
assert(probeMessages.at(-1)?.code === "NOT_READY", "설정 전에 입장이 허용됨");
assert(!probeMessages.some(message => message.t === "stage"), "입장 전 소켓이 방 상태를 받음");

const teamNames = Array.from({ length: teamCount }, (_, i) => `${i + 1}조`);
// 관리자 설정: 방 이름, 사용할 게임, 게임별 시간(첫 게임만 20초로 변경).
const customDuration = games[0].kind === "reflex" ? {} : { [games[0].id]: 20 };
const billboardLines = ["시뮬레이션 첫 줄", "시뮬레이션 둘째 줄", "시뮬레이션 셋째 줄"];
const billboardTicker = "봇 시뮬레이션 전광판 롤링 문구";
const setup = { t: "setup", title: "봇 테스트", entryCode, teams: teamNames, gameIds: games.map(game => game.id), durations: customDuration, billboardLines, billboardTicker };
send(admin, { ...setup, mode: solo ? "solo" : "team" });
await until(() => stage.title === "봇 테스트" && stage.teams.length === teamCount && stage.billboardTicker === billboardTicker, "방 설정");
assert(stage.mode === (solo ? "solo" : "team") && stage.gameIds.length === games.length, "방 설정이 저장되지 않음");
assert(stage.billboardLines.join("|") === billboardLines.join("|") && stage.entryCode === entryCode, "전광판 문구 또는 입장 코드가 저장되지 않음");

const dashboard = async password => localPost("/api/dashboard", { password });
assert((await dashboard(invalidPassword)).status === 401, "대시보드가 잘못된 비밀번호를 통과시킴");
const unconfirmed = await localPost("/api/tickets", { password });
assert(unconfirmed.status === 400, "결제 확인 없이 1일권 발급");
const ticketResponse = await localPost("/api/tickets", { password, paymentConfirmed: true });
assert(ticketResponse.status === 201, "슈퍼 관리자가 1일 이용권을 발급하지 못함");
const { code: ticketCode, pass: issuedPass } = await ticketResponse.json();
const ticketRoomResponse = await localPost("/api/rooms", { ticketCode, title: "이용권 방", mode: "solo" });
assert(ticketRoomResponse.status === 201, "유효한 이용권으로 방을 만들지 못함");
const ticketRoom = await ticketRoomResponse.json();
assert(roomCode.test(ticketRoom.code), "이용권 방 응답 오류");
assert(ticketRoom.access === "day" && ticketRoom.expiresAt === issuedPass.expiresAt && ticketRoom.expiresAt - issuedPass.issuedAt === 86400000, "1일권 방 운영 시간");
const replayResponse = await localPost("/api/rooms", { ticketCode, title: "중복 방", mode: "team" });
assert(replayResponse.status === 403, "이용권을 두 번 사용해 방을 만들 수 있음");
const listed = async () => (await (await dashboard(password)).json()).rooms.find(room => room.code === code);
await sleep(300);
assert((await listed())?.title === "봇 테스트", "대시보드에 방이 보이지 않음");
const ticketData = await (await dashboard(password)).json();
assert(ticketData.passes.some(pass => pass.roomCode === ticketRoom.code && pass.redeemedAt), "이용권 사용 상태가 관리자 목록에 저장되지 않음");
await localPost(`/api/rooms/${ticketRoom.code}/close`, { password });

send(probe, { t: "enter", entryCode: entryCode + "x" });
await sleep(200);
assert(probeMessages.at(-1)?.code === "BAD_ENTRY_CODE", "틀린 코드가 통과됨");
send(probe, { t: "enter", entryCode });
await sleep(200);
assert(probeMessages.at(-1)?.t === "entered" && probeMessages.at(-1).teams.length === teamCount && probeMessages.at(-1).mode === stage.mode, "조 목록을 받지 못함");
probe.close();

const plaza = new Map();
let tagSnapshot = null;
let costumes = null;
let plazaScores = null;
const onScreenMessage = message => {
  if (message.t === "plaza") {
    plaza.clear();
    for (const player of message.players) plaza.set(player.id, player);
  }
  if (message.t === "plazaPlayer") plaza.set(message.player.id, message.player);
  if (message.t === "tagLooks") costumes = message;
  if (message.t === "tag") tagSnapshot = message;
  if (message.t === "plazaScores") plazaScores = message;
  if (message.t === "plazaRemove") plaza.delete(message.playerId);
  notify();
};
let screen = await connect(code, onScreenMessage);
send(screen, { t: "screen", key: screenKey });

const clock = { offset: 0 };
const bots = [];
for (let i = 0; i < playerCount; i++) {
  const bot = { i, personal: null, token: null, stage: null, error: null };
  bot.socket = await connect(code, message => {
    if (message.t === "joined") { bot.token = message.token; bot.personal = message.personal; }
    if (message.t === "personal") bot.personal = message.personal;
    if (message.t === "stage") { bot.stage = message.stage; clock.offset = Math.max(clock.offset, message.now - Date.now()); }
    if (message.t === "error") bot.error = message;
    notify();
  });
  send(bot.socket, { t: "join", entryCode, teamId: solo ? "" : stage.teams[i % teamCount].id, name: `이름${i}`, nickname: `봇${i}` });
  bots.push(bot);
}
await until(() => stage.playerCount === playerCount && bots.every(bot => bot.personal), "전원 입장", 60000);
console.log(`전원 입장 완료, 큰 화면 메시지 크기 ${stageBytes}바이트`);

const dupMessages = [];
const dup = await connect(code, message => dupMessages.push(message));
send(dup, { t: "join", entryCode, teamId: solo ? "" : stage.teams[0].id, name: "중복", nickname: "봇0" });
await sleep(200);
assert(dupMessages.at(-1)?.code === "NICKNAME_TAKEN", "중복 닉네임이 통과됨");
dup.close();

// 참가자가 들어온 뒤에는 진행 방식을 바꿀 수 없어야 합니다.
send(admin, { ...setup, mode: solo ? "team" : "solo", teams: solo ? ["1조"] : [] });
await sleep(300);
assert(stage.mode === (solo ? "solo" : "team"), "입장 후 진행 방식이 바뀜");

// 재접속: 같은 토큰으로 돌아오면 인원이 늘지 않아야 합니다.
const returning = bots[0];
await until(() => plaza.size === playerCount && returning.personal, "전광판 광장 전원 표시", 8000);
assert([...plaza.values()].every(player => player.avatar === null && player.avatarBase === "male" && Object.keys(player).sort().join() === "avatar,avatarBase,id,nickname,teamId"), "광장의 기본 캐릭터 또는 개인정보 처리 오류");
const avatar = "1" + BLANK_AVATAR.slice(1);
const updatedAvatar = "2" + BLANK_AVATAR.slice(1);
const returningId = returning.personal.playerId;
for (const base of ["male", "female", ...Object.keys(OUTFITS)]) {
  const suit = base === "male" ? "cat" : base === "female" ? "bunny" : base;
  const style = decodeStyle(base);
  deepStrictEqual(style, { suit, clothes: "basic", hat: "none", color: "default", item: "none" });
  assert(encodeStyle(style) === suit && styleColor(style) === OUTFITS[suit].color, "기존 캐릭터 호환 실패");
}
const savedBase = encodeStyle(costume);
for (const [drawing, avatarBase] of [
  [avatar, "male"], [updatedAvatar, "female"], [null, "female"], [updatedAvatar, "cat"], [avatar, "bear"],
  [avatar, "bunny"], [updatedAvatar, "dino"], [updatedAvatar, legacyBase], [avatar, "penguin"],
  [null, savedBase], [updatedAvatar, savedBase],
]) {
  send(returning.socket, { t: "avatar", avatar: drawing, avatarBase });
  await until(() => returning.personal.avatar === drawing && returning.personal.avatarBase === avatarBase
    && plaza.get(returningId)?.avatar === drawing && plaza.get(returningId)?.avatarBase === avatarBase, "캐릭터 저장 및 전광판 반영", 8000);
}
// 잘못된 조합은 서버가 거부하고, 직전에 저장한 그림과 꾸미기는 유지해야 합니다.
for (const avatarBase of [
  "dino:overalls:crown:purple", "dino:tee:cap:unknown:flower", savedBase + ":extra", { ...costume },
  "dragon:pilot:raincoat:teal:lantern", "dragon:raincoat:pilot:teal:constructor", "__proto__",
]) {
  returning.error = null;
  send(returning.socket, { t: "avatar", avatar: null, avatarBase });
  await until(() => returning.error?.code === "BAD_MESSAGE", "잘못된 꾸미기 거부", 4000);
}
returning.error = null;
screen.close();
plaza.clear();
screen = await connect(code, onScreenMessage);
send(screen, { t: "screen", key: screenKey });
await until(() => plaza.size === playerCount && plaza.get(returningId)?.avatar === updatedAvatar
  && plaza.get(returningId)?.avatarBase === savedBase, "전광판 재연결 후 캐릭터 표시", 8000);
returning.personal = null;
returning.socket.close();
await sleep(200);
returning.socket = await connect(code, message => {
  if (message.t === "personal") returning.personal = message.personal;
  if (message.t === "stage") returning.stage = message.stage;
  if (message.t === "tagLooks") returning.costumes = message;
  notify();
});
send(returning.socket, { t: "resume", token: returning.token });
await until(() => returning.personal && stage.playerCount === playerCount, "재접속");
assert(returning.personal.avatar === updatedAvatar && returning.personal.avatarBase === savedBase, "재접속 후 그림·꾸미기 유실");
deepStrictEqual(decodeStyle(returning.personal.avatarBase), costume);
console.log("광장 표시·기존 캐릭터 호환·꾸미기 저장과 검증·폰과 전광판 재접속 통과");

const now = () => Date.now() + clock.offset;
// 전광판에 보인 현재 위치에서 가장 가까운 작업 지점까지 걷고 아래를 조준한다.
// 점수와 소유권은 서버가 판정한다. 파이프는 물이 닿은 곳에서부터 이어 간다.
function playField(bot, id, startedAt, endsAt) {
  const tick = setInterval(() => {
    if (now() >= endsAt || tagSnapshot?.startedAt !== startedAt) return;
    const { frame } = tagSnapshot;
    if (frame.field !== id) return;
    const me = frame.players.find(p => p.id === bot.personal.playerId);
    if (!me) return;
    const { size, cells, owners } = frame;
    let dx = 0, dy = 0, distance = Infinity;
    for (let cell = 0; cell < size * size; cell++) {
      if (id === "paint" && owners[cell] === me.side) continue;
      if (id === "territory" && owners[cell]) continue;
      if (id === "garden" && cells[cell] === 2) continue;
      if (id === "fruit" && !cells[cell]) continue;
      if (id === "pipes" && (cells[cell] !== 5 || !(cells[cell - 1] & 16))) continue;
      const x = cell % size + .5 - me.x, y = Math.floor(cell / size) + .5 - me.y;
      const d = Math.hypot(x, y);
      if (d < distance) { distance = d; dx = x; dy = y; }
    }
    const scale = Math.max(1, distance);
    send(bot.socket, {
      t: "fieldMove", startedAt, x: dx / scale, y: dy / scale,
      angle: distance > .05 ? Math.atan2(dx, -dy) : me.angle, pitch: -1.48, active: distance < .48,
    });
  }, 150);
  return () => clearInterval(tick);
}

// 일반 종목은 폰처럼 0.5초마다 입력을 묶어 보낸다.
function playBot(bot, def, seed, startedAt, endsAt) {
  if (isFieldGame(def.id)) return playField(bot, def.id, startedAt, endsAt);
  const skill = 0.5 + ((bot.i * 37) % 100) / 200;
  const buffer = [];
  const push = input => buffer.push({ at: now(), input });
  const flush = setInterval(() => { if (buffer.length) send(bot.socket, { t: "input", startedAt, inputs: buffer.splice(0, 40) }); }, 500);
  let index = 0;
  let value = 0;
  let foot = "L";
  const step = setInterval(() => {
    if (now() >= endsAt) return;
    switch (def.kind) {
      case "blaster":
        send(bot.socket, { t: "blasterAim", angle: bot.i + index++ * .1, fire: true });
        send(bot.socket, { t: "tagMove", x: Math.cos(bot.i), y: Math.sin(bot.i) });
        break;
      case "trail":
        send(bot.socket,{t:"trail",action:"shake"});
        if(index++%6===0)send(bot.socket,{t:"trail",action:index%12===1?"right":"left"});
        if(index%4===0)send(bot.socket,{t:"trail",action:"use"});
        break;
      case "relay":
        send(bot.socket, { t: "relayShake", at: Math.round(now()) });
        break;
      case "water":
        send(bot.socket, { t: "waterDrop" });
        send(bot.socket, { t: "waterBlock", active: bot.i % 3 === 0 });
        send(bot.socket, { t: "tagMove", x: Math.cos(bot.i), y: Math.sin(bot.i) });
        break;
      case "wall":
      case "lava":
      case "zombie":
      case "drive":
      case "flight":
      case "tag":
        if (def.kind==="drive"||def.kind==="flight") send(bot.socket,{t:"driveAction",action:["boost","use",def.kind==="drive"?"drift":index%2?"down":"up"][index++%3]});
        if (def.kind === "tag") {
          send(bot.socket, { t: "tagDash" });
          if (index++ % 5 === 0) send(bot.socket,{ t:"tagItem" });
        }
        send(bot.socket, { t: "tagMove", x: Math.cos(bot.i), y: Math.sin(bot.i) });
        break;
      case "counter": push({ type: "count", n: 1 }); break;
      case "race": foot = foot === "L" ? "R" : "L"; push({ type: "foot", foot }); break;
      case "gauge": push({ type: "gauge", ms: 100 * skill }); break;
      case "typing":
        push({ type: "typed", index, text: "틀린 문장", done: true });
        push({ type: "typed", index, text: typingSentences(def, seed, index + 1).at(-1), done: true });
        index += 1;
        break;
      case "quiz":
        if (def.goal && index >= def.goal) break;
        push({ type: "answer", index, choice: question(def.id, seed, index).answer });
        index += 1;
        break;
      case "memory":
        if (index >= Math.max(2, Math.round(skill * 8))) { push({ type: "memory", index, cells: [] }); break; }
        push({ type: "memory", index, cells: memoryPattern(seed, index) });
        index += 1;
        break;
      case "updown":
        value += 1;
        if (value <= 100) push({ type: "guess", value: bot.i % 7 === 0 ? secretNumber(seed) : value });
        break;
    }
  }, def.kind === "reflex" ? 100000 : Math.round(120 / skill));
  // 리듬: 노트 시각에 맞춰 누릅니다. 실력이 낮을수록 어긋나고, 가끔 다른 줄을 눌러 감점됩니다.
  const notes = def.kind === "rhythm" ? rhythmChart({ ...def, durationSec: (endsAt - startedAt) / 1000 }, seed).map((note, i) => setTimeout(() => {
    push({ type: "tap", lane: (bot.i + i) % 9 === 0 ? (note.lane + 1) % RHYTHM_LANES : note.lane });
  }, Math.max(0, startedAt + note.at + Math.round((1 - skill) * 300) - 40 - now()))) : [];
  if (def.kind === "reflex") setTimeout(() => push({ type: "reflex", ms: bot.i % 11 === 0 ? 10 : 150 + (bot.i % 200) }), Math.max(0, startedAt + reflexDelay(seed, bot.personal.playerId) - now()));
  return () => { clearInterval(flush); clearInterval(step); notes.forEach(clearTimeout); };
}

send(admin, { t: "openSelect" });
await until(() => stage.phase === "select", "게임 선택");

// 사용하지 않기로 한 게임은 고를 수 없어야 합니다(일부 게임만 돌릴 때 검사).
const unused = catalog.games.find(game => !games.includes(game));
if (unused) {
  send(admin, { t: "pick", gameId: unused.id });
  await sleep(300);
  assert(stage.phase === "select", "제외한 게임이 선택됨");
}

const expected = new Map(stage.teams.map(team => [team.id, 0]));
// 같은 게임을 다시 고를 수 있는지 보려고 첫 게임을 마지막에 한 번 더 합니다.
const sequence = [...games, games[0]];
for (const def of sequence) {
  send(admin, { t: "pick", gameId: def.id });
  await until(() => stage.phase === "rules" && stage.gameId === def.id, `${def.id} 룰`);
  send(admin, { t: "start" });
  await until(() => stage.phase === "playing", `${def.id} 시작`);
  if (customDuration[def.id]) assert(stage.phaseEndsAt - stage.startedAt === customDuration[def.id] * 1000, `${def.id}: 설정한 시간이 적용되지 않음`);
  const started = Date.now();
  // 시연 시간을 줄이려고 제한 시간이 긴 게임은 6초 뒤 관리자가 끝냅니다(순간 포착은 끝까지).
  const stoppers = bots.map(bot => playBot(bot, def, stage.seed, stage.startedAt, stage.phaseEndsAt));
  const startedAt = stage.startedAt;
  await until(() => plazaScores?.startedAt === startedAt && plazaScores.scores.length === playerCount, "전광판 개인 점수 목록", 5000);
  if (isArena(def.kind) || isFieldGame(def.id)) {
    await until(() => tagSnapshot?.startedAt === startedAt, def.id + " 전광판 연결", 5000);
    const frame = tagSnapshot.frame;
    const players = new Map(frame.players.map(p => [p.id, p]));
    assert(frame.players.length === playerCount && players.size === playerCount
      && bots.every(bot => players.has(bot.personal.playerId)), def.id + " 실제 접속자와 경기 명단 불일치");
    assert(frame.players.every(p => !p.name.includes("이름")), "실명 노출");
    if (isFieldGame(def.id)) {
      assert(frame.field === def.id && frame.size > 0 && frame.cells.length >= frame.size ** 2
        && frame.owners.length === frame.cells.length, def.id + " 공유 경기장");
      const sides = bots.map(bot => players.get(bot.personal.playerId).side);
      assert(sides.every((side, i) => side > 0 && (solo || side === 1 + i % teamCount))
        && new Set(sides).size === (solo ? playerCount : Math.min(teamCount, playerCount)), def.id + " 개인·조별 색상");
      await until(() => tagSnapshot.frame.players.some(p => p.score > 0)
        && tagSnapshot.frame.players.some(p => Math.hypot(p.x - players.get(p.id).x, p.y - players.get(p.id).y) > .2),
        def.id + " 이동 및 득점", 6000);
    }
    if (["wall", "lava", "zombie"].includes(def.kind)) assert(frame.survival === def.kind, "생존 종목");
    if (def.kind === "drive" || def.kind === "flight") assert(Number.isFinite(frame.road), "주행 코스");
    if (def.kind === "water") assert(frame.size > 0 && frame.players.every(p => p.hp >= 0 && p.hp <= 3), "물풍선 체력");
    if (def.kind === "blaster") await until(() => tagSnapshot.frame.players.some(p => p.shot > 0), "사격 동작", 5000);
  }
  if (def.kind === "relay") {
    await until(() => tagSnapshot?.startedAt === startedAt && tagSnapshot.frame.relay && tagSnapshot.frame.players.length === playerCount && tagSnapshot.frame.players.every(p => p.distance > 0), "리듬 계주 전원 출발");
  }
  if (def.kind === "tag") {
    await until(() => tagSnapshot?.startedAt === startedAt && tagSnapshot.frame.players.some(p => p.score > 0), "술래잡기 전광판");
    await until(() => costumes?.startedAt === startedAt && returning.costumes?.startedAt === startedAt, "전광판과 폰에 술래잡기 외형 전달", 5000);
    for (const snapshot of [costumes, returning.costumes]) {
      deepStrictEqual(snapshot.looks[returningId], { avatar: updatedAvatar, avatarBase: savedBase });
    }
    const actors = tagSnapshot.frame.players;
    assert(actors.filter(p => p.it).length === (playerCount === 1 ? 0 : 1) && actors.length === playerCount, "술래 또는 참가자 수");
    assert(actors.every(p => Math.abs(p.x) <= TAG_EDGE && Math.abs(p.y) <= TAG_EDGE && !p.name.includes("이름")), "위치 또는 실명 노출");
  }
  if (def.id === "tap") {
    await until(() => (
      plazaScores?.startedAt === startedAt && plazaScores.scores.some(([id, label]) => id === returningId && /^[1-9]/.test(label))
    ), "전광판 개인 점수 갱신", 5000);
  }
  const limit = def.kind === "reflex" ? 13000 : 6000;
  const endEarly = setTimeout(() => send(admin, { t: "endGame" }), limit);
  await until(() => stage.phase === "result", `${def.id} 종료`);
  clearTimeout(endEarly);
  stoppers.forEach(stopBot => stopBot());
  assert(stage.expiresAt === expiresAt, "게임으로 방 만료 시각이 바뀜");
  const ranking = stage.teamRanking;
  assert(ranking.length === teamCount, `${def.id}: 조 순위 수`);
  assert(ranking.every((row, i) => i === 0 || ranking[i - 1].average >= row.average), `${def.id}: 평균 정렬 오류`);
  assert(ranking.every(row => row.points === (row.members ? [10, 7, 5][row.rank - 1] ?? 1 : 0)), `${def.id}: 순위별 점수(10·7·5·1)가 아님`);
  for (const row of ranking) expected.set(row.teamId, expected.get(row.teamId) + row.points);
  assert(stage.teams.every(team => team.score === expected.get(team.id)), `${def.id}: 누적 점수 불일치`);
  assert(stage.top.length > 0 && stage.top.length <= 10, `${def.id}: 상위 목록`);
  const best = ranking[0];
  console.log(`${def.id.padEnd(10)} ${String(Date.now() - started).padStart(6)}ms  1등 ${best ? `${stage.teams.find(team => team.id === best.teamId).name}(평균 ${best.average.toFixed(1)})` : "개인전"}  MVP ${stage.top[0].nickname} ${stage.top[0].label}  화면메시지 ${stageBytes}B`);
  send(admin, { t: "openSelect" });
  await until(() => stage.phase === "select", "다음 선택");
}
assert(stage.played.length === sequence.length, "진행 게임 수");
await until(() => adminInfo.rounds.length === sequence.length, "관리자 통계");
assert(adminInfo.rounds.every((round, i) => round.round === i + 1 && round.gameId === sequence[i].id && round.teamRanking.length === teamCount), "라운드 통계 오류");
assert(stage.played.every(entry => entry.mvps.length > 0), "전광판 개인 1등 누락");
await sleep(300);
assert((await listed())?.rounds === sequence.length, "대시보드 라운드 수 불일치");

// 개인 누적 순위: 전광판 TOP 10이 관리자 전체 점수와 맞아야 합니다.
const byScore = adminInfo.players.toSorted((a, b) => b.score - a.score);
assert(stage.leaders.length === Math.min(10, playerCount), "개인 순위 수");
assert(stage.leaders.every((leader, i) => leader.score === byScore[i].score && (i === 0 || stage.leaders[i - 1].score >= leader.score)), "개인 순위가 점수와 다름");
assert(stage.leaders[0].rank === 1 && byScore[0].score > 0, "개인 1등 없음");
// 행사장 화면 데이터에는 가린 이름만 있어야 합니다(봇 실명은 이름0, 이름1 …).
assert(stage.leaders.every(leader => /^봇\d+ \(이\*+\d\)$/.test(leader.display)), "닉네임 (가린 이름) 표기가 아님");
assert(!JSON.stringify(stage).includes("이름"), "행사장 데이터에 실명이 포함됨");

// 행사장 화면 탭: 관리자가 순위로 바꿀 수 있고, 게임을 시작하면 진행으로 돌아옵니다.
send(admin, { t: "screenTab", tab: "ranking" });
await until(() => stage.screenTab === "ranking", "순위 탭 전환");
send(admin, { t: "openSelect" });
await until(() => stage.phase === "select", "탭 확인용 선택");
send(admin, { t: "pick", gameId: games[0].id });
await until(() => stage.phase === "rules", "탭 확인용 룰");
send(admin, { t: "start" });
await until(() => stage.screenTab === "progress" && stage.phase === "countdown", "시작 시 진행 탭 복귀");
send(admin, { t: "screenTab", tab: "ranking" });
await sleep(300);
assert(stage.screenTab === "progress", "게임 중 순위 탭으로 바뀜");
await until(() => stage.phase === "playing", "탭 확인용 시작");
send(admin, { t: "endGame" });
await until(() => stage.phase === "result", "탭 확인용 종료");

// 결과 화면에서 같은 게임을 바로 다시 고를 수 있습니다.
send(admin, { t: "pick", gameId: games[0].id });
await until(() => stage.phase === "rules" && stage.gameId === games[0].id, "결과에서 같은 게임 재선택");
assert(stage.teamRanking.length === 0 && stage.top.length === 0, "재선택 후 지난 판 결과가 남아 있음");
send(admin, { t: "openSelect" });
await until(() => stage.phase === "select", "재선택 후 게임 선택");

// 상품 후보 표시
send(admin, { t: "prize", playerId: byScore[0].id, on: true });
await until(() => adminInfo.players.find(player => player.id === byScore[0].id).prize, "상품 후보 표시");
send(admin, { t: "finish" });
await until(() => stage.phase === "final", "최종 발표");

// 최종 발표 뒤에도 점수를 유지한 채 게임을 더 할 수 있습니다.
const roundsAtFinal = stage.played.length;
const scoresAtFinal = JSON.stringify(stage.teams.map(team => team.score));
send(admin, { t: "openSelect" });
await until(() => stage.phase === "select", "최종 발표 후 게임 선택");
assert(stage.played.length === roundsAtFinal && JSON.stringify(stage.teams.map(team => team.score)) === scoresAtFinal, "최종 발표 후 점수가 바뀜");
for (const bot of bots) bot.socket.close();
console.log("통과: 입장·조·재접속·전 게임·중복 선택·점수 합계·개인 순위 검증 완료");
if (!solo) console.log("조 순위:", stage.teams.toSorted((a, b) => b.score - a.score).slice(0, 5).map(team => `${team.name} ${team.score}점`).join(", "));
console.log("개인 순위:", stage.leaders.slice(0, 5).map(leader => `${leader.rank}. ${leader.nickname} ${leader.score}점`).join(", "));

// 점수 초기화: 점수·기록만 지우고 참가자와 설정은 남습니다. 그 뒤 같은 게임을 또 할 수 있습니다.
send(admin, { t: "resetScores" });
await until(() => stage.played.length === 0 && stage.phase === "select" && adminInfo.rounds.length === 0, "점수 초기화");
assert(stage.leaders.length === 0 && stage.teams.every(team => team.score === 0), "점수가 남아 있음");
assert(adminInfo.players.length === playerCount && adminInfo.players.every(player => player.score === 0 && !player.prize), "참가자 점수가 남아 있음");
assert(stage.title === "봇 테스트" && adminInfo.entryCode === entryCode, "초기화 때 설정이 지워짐");
send(admin, { t: "pick", gameId: games[0].id });
await until(() => stage.phase === "rules", "초기화 후 게임 선택");
console.log("통과: 점수 초기화");

// --keep이 없으면 방을 닫아 수동 종료를 검사하고 목록을 비웁니다.
if (!options.keep) {
  let adminClosed = false;
  admin.addEventListener("close", () => { adminClosed = true; });
  const closed = await localPost(`/api/rooms/${code}/close`, { password });
  assert(closed.ok, "방 닫기 실패");
  await sleep(500);
  assert(adminClosed, "닫은 방의 연결이 끊기지 않음");
  assert(!(await listed()), "닫은 방이 대시보드에 남음");
  // 닫힐 때 연결이 없던 폰도 재접속을 반복하지 않도록 닫혔다는 안내를 받아야 합니다.
  const late = await new Promise((resolve, reject) => {
    const socket = localSocket(code);
    let message = null;
    socket.onmessage = event => { message = readMessage(event); };
    socket.onclose = event => resolve({ message, closeCode: event.code });
    socket.onerror = () => reject(new Error("닫힌 방 접속이 거절됨"));
  });
  assert(late.message?.code === "CLOSED" && late.closeCode === 1000, "닫힌 방 접속에 종료 안내가 없음");
  console.log("통과: 방 닫기");
}
admin.close();
screen.close();
process.exit(0);
