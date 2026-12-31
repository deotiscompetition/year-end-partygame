"use client";
import { RotateCw, Smartphone } from "lucide-react";
import { isArena, isFieldGame } from "@/game/engine";

import { useSearchParams } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { AvatarEditor } from "@/components/play/AvatarEditor";
import { preload } from "react-dom";
import { GameViewport } from "./GameViewport";
import { CharacterShowcase } from "./CharacterShowcase";
import { TagGame } from "@/components/TagGame";
import { GamePad } from "@/components/play/GamePad";
import { ConnectionEnded, GameArt, Notice, stageGame } from "@/components/shared";
import catalog from "@/content/games.json";
import type { GameMode, Personal, ServerMessage, StageView, TeamInfo } from "@/game/protocol";

type LiveRank = Extract<ServerMessage, { t: "live" }>;
import { loadPlayer, savePlayer } from "@/room/storage";
import { secondsLeft, useNow, useRoom } from "@/room/useRoom";

const noSubscribe = () => () => {};
const field = "rounded-xl border border-line bg-night px-4 py-3 text-lg text-snow";
const submit = "rounded-xl bg-gold py-3 text-lg font-bold text-night disabled:opacity-40";

/** 틀린 코드·중복 닉네임은 해당 단계에 머물며 안내만 합니다. */
export function PlayRoom() {
  const value = (useSearchParams().get("room") ?? "").trim().toUpperCase();
  const code = /^[A-Z2-9]{4}$/.test(value) ? value : "";
  return code ? <PlayerSession key={code} code={code} /> :
    <Notice title="초대 링크를 확인해 주세요">진행자에게 새 초대 링크를 받거나 전광판의 QR 코드를 다시 찍어 주세요.</Notice>;
}

function PlayerSession({ code }: { code: string }) {
  const stored = useSyncExternalStore(noSubscribe, () => loadPlayer(code), () => null);
  const [token, setToken] = useState<string | null>(null);
  const activeToken = token ?? stored;

  const [entryCode, setEntryCode] = useState("");
  const [teams, setTeams] = useState<TeamInfo[] | null>(null);
  const [mode, setMode] = useState<GameMode>("team");
  const [teamId, setTeamId] = useState("");
  const [personal, setPersonal] = useState<Personal | null>(null);
  const [error, setError] = useState("");
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [motionReady, setMotionReady] = useState(false);
  const [live, setLive] = useState<LiveRank | null>(null);

  function handle(message: ServerMessage) {
    switch (message.t) {
      case "entered":
        setTeams(message.teams);
        setTeamId("");
        setMode(message.mode);
        setError("");
        break;
      case "joined":
        savePlayer(code, message.token);
        setToken(message.token);
        setPersonal(message.personal);
        setError("");
        break;
      case "personal":
        setPersonal(message.personal);
        break;
      case "live":
        setLive(message);
        break;
      case "error":
        if (message.code === "BAD_TOKEN") {
          savePlayer(code, null);
          setToken(null);
          setPersonal(null);
          setEditingAvatar(false);
          setTeams(null);
          setEntryCode("");
          setError("저장한 참가 정보를 확인하지 못했어요. 진행자에게 입장 코드를 확인해 주세요.");
        } else if (message.code === "CLOSED" || message.code === "KICKED") {
          savePlayer(code, null);
        } else if (message.code === "BAD_ENTRY_CODE" || message.code === "TOO_MANY_ATTEMPTS" || message.code === "NOT_READY" || message.code === "BAD_TEAM") {
          setTeams(null);
          setTeamId("");
          if (message.code !== "NOT_READY") setEntryCode("");
          setError(message.code === "BAD_TEAM" ? "조 구성이 바뀌었어요. 입장 코드를 다시 입력하고 조를 선택해 주세요."
            : message.code === "BAD_ENTRY_CODE" ? "입장 코드가 맞지 않아요. 진행자가 알려 준 코드를 다시 입력해 주세요." : message.message);
        } else if (message.code === "ROOM_FULL") {
          setError(message.message + " 등록한 분은 처음 참여한 브라우저에서 초대 링크를 다시 열어 주세요. 처음 오셨다면 진행자에게 빈자리를 확인해 주세요.");
        } else if (message.code === "NICKNAME_TAKEN") {
          setError("이미 쓰고 있는 닉네임이에요. 다른 닉네임으로 등록해 주세요.");
        } else {
          setError(message.message);
        }
        break;
    }
  }

  const { connected, joining, stage, tag, tagLooks, offset, send, ended, reconnect } = useRoom({
    code,
    hello: () => (activeToken ? { t: "resume", token: activeToken } : null),
    onMessage: handle,
  });

  if (ended === "closed") return <Notice title="게임이 종료되었습니다">이용 시간이 끝났거나 진행자가 방을 닫았어요. 새 게임은 진행자가 공유한 초대 링크나 QR 코드로 입장해 주세요.</Notice>;
  if (ended) return <ConnectionEnded ended={ended} onRetry={reconnect} />;
  if (activeToken && !personal) return <Notice title="다시 연결하는 중…" />;

  if (!personal) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-5 p-6">
        <h1 className="text-3xl font-black text-gold">{stage?.title ?? catalog.site.name}</h1>
        {error && <p role="alert" className="rounded-lg bg-berry/20 p-3 text-sm">{error}</p>}
        {!connected && <p role="status" className="text-sm text-mist">서버에 연결하는 중…</p>}
        {joining && <p role="status" className="text-sm text-mist">참가 정보를 확인하고 있어요…</p>}
        {!teams && (
          <CodeStep value={entryCode} onChange={setEntryCode} disabled={!connected || joining} onSubmit={() => { setError(""); send({ t: "enter", entryCode: entryCode.trim() }); }} />
        )}
        {teams && mode === "team" && !teamId && <TeamStep teams={teams} onPick={id => { setError(""); setTeamId(id); }} />}
        {teams && (mode === "solo" || teamId) && (
          <ProfileStep
            team={teams.find(team => team.id === teamId)}
            disabled={!connected || joining}
            onBack={mode === "team" ? () => { setError(""); setTeamId(""); } : undefined}
            onSubmit={(name, nickname) => { setError(""); send({ t: "join", entryCode: entryCode.trim(), teamId, name, nickname }); }}
          />
        )}
      </main>
    );
  }

  if (!stage) return <Notice title="다시 연결하는 중…" />;
  const canEditAvatar = stage.phase !== "countdown" && stage.phase !== "playing";
  return (
    <GameViewport connected={connected} playing={stage.phase === "playing"}
      preparing={!editingAvatar && (stage.phase === "rules" || stage.phase === "countdown")}
      wide={isFieldGame(stage.gameId) || ["drive", "flight", "blaster"].includes(stageGame(stage)?.id ?? "")}
      header={<>
        <span className="truncate font-bold">{personal.nickname}{stage.mode === "team" && ` · ${stage.teams.find(team => team.id === personal.teamId)?.name}`}</span>
        {canEditAvatar && !editingAvatar && (
          <button type="button" className="ml-auto shrink-0 rounded-lg border border-gold/60 px-3 py-2 font-bold text-gold"
            onClick={() => setEditingAvatar(true)}>캐릭터 꾸미기</button>
        )}
        {!connected && <span className="shrink-0 text-berry">다시 연결 중…</span>}
      </>}>
      <div className="min-h-0 flex-1">
        {editingAvatar && (
          <div className="h-full" hidden={!canEditAvatar}>
            <AvatarEditor avatar={personal.avatar} avatarBase={personal.avatarBase} connected={connected} onClose={() => setEditingAvatar(false)}
              onSave={(avatar, avatarBase) => { setError(""); return send({ t: "avatar", avatar, avatarBase }); }} />
            {error && <span role="alert" className="absolute inset-x-4 bottom-3 text-center text-berry">{error}</span>}
          </div>
        )}
        {!connected && !canEditAvatar && (
          <section role="status" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <h2 className="text-xl font-black text-gold">경기에 다시 연결하고 있어요</h2>
            <p className="text-mist">연결되면 서버에 기록된 점수부터 이어서 진행해요.</p>
          </section>
        )}
        {(connected || canEditAvatar) && (!editingAvatar || !canEditAvatar) && (
          stage.phase === "playing" && (isFieldGame(stage.gameId) || isArena(stageGame(stage)?.kind)) ?
            <TagGame key={stage.startedAt} startedAt={stage.startedAt} looks={tagLooks} frame={tag} playerId={personal.playerId}
              teamName={stage.teams.find(t=>t.id===personal.teamId)?.name} send={send} end={stage.phaseEndsAt} offset={offset} /> :
          <Phase stage={stage} personal={personal} live={live?.startedAt === stage.startedAt ? live : null} offset={offset} send={send} motionReady={motionReady} onMotionReady={() => setMotionReady(true)} />
        )}
      </div>
    </GameViewport>
  );
}

function CodeStep({ value, onChange, disabled, onSubmit }: { value: string; onChange: (value: string) => void; disabled: boolean; onSubmit: () => void }) {
  return (
    <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit(); }} className="flex flex-col gap-3">
      <label className="flex flex-col gap-2 font-bold">
        입장 코드
        <input required autoFocus maxLength={20} autoComplete="off" value={value} onChange={event => onChange(event.target.value)} placeholder="진행자가 알려 준 코드" className={field} />
      </label>
      <button disabled={disabled || !value.trim()} className={submit}>입장하기</button>
    </form>
  );
}

function TeamStep({ teams, onPick }: { teams: TeamInfo[]; onPick: (id: string) => void }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-bold">우리 조를 골라 주세요</h2>
      <div className="grid grid-cols-2 gap-2">
        {teams.map(team => (
          <button key={team.id} onClick={() => onPick(team.id)} className="flex items-center gap-2 rounded-xl border border-line bg-panel p-4 text-left text-lg font-bold">
            <span className="size-4 shrink-0 rounded-full" style={{ background: team.color }} />
            <span className="truncate">{team.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ProfileStep({ team, disabled, onBack, onSubmit }: { team?: TeamInfo; disabled: boolean; onBack?: () => void; onSubmit: (name: string, nickname: string) => void }) {
  const [name, setName] = useState("");
  const [nickname, setNickname] = useState("");
  return (
    <form onSubmit={(event: FormEvent) => { event.preventDefault(); onSubmit(name.trim(), nickname.trim()); }} className="flex flex-col gap-3">
      {team && (
        <p className="flex items-center gap-2 font-bold">
          <span className="size-4 rounded-full" style={{ background: team.color }} />
          {team.name}
          <button type="button" disabled={disabled} onClick={onBack} className="ml-auto text-sm font-normal text-mist underline">조 다시 고르기</button>
        </p>
      )}
      <label className="flex flex-col gap-1 font-bold">
        이름
        <input required maxLength={20} autoComplete="name" value={name} onChange={event => setName(event.target.value)} className={field} />
      </label>
      <label className="flex flex-col gap-1 font-bold">
        닉네임 <span className="text-xs font-normal text-mist">행사장 화면에 표시돼요</span>
        <input required maxLength={12} autoComplete="off" value={nickname} onChange={event => setNickname(event.target.value)} className={field} />
      </label>
      <button disabled={disabled || !name.trim() || !nickname.trim()} className={submit}>등록하기</button>
    </form>
  );
}

type Send = ReturnType<typeof useRoom>["send"];

function RotatePhone({message}:{message:string}) {
  return <div className="flex flex-col items-center gap-3 text-gold landscape:hidden">
    <div aria-hidden className="flex items-center gap-3">
      <Smartphone size={38} className="text-mist" /><RotateCw size={24} /><Smartphone size={48} className="rotate-90" />
    </div>
    <strong className="text-xl">{message}</strong>
    <p className="text-sm text-snow">가로로 돌린 뒤 상단의 전체 화면 버튼을 눌러 보세요.</p>
  </div>;
}

function Phase({ stage, personal, live, offset, send, motionReady, onMotionReady }: { stage: StageView; personal: Personal; live: LiveRank | null; offset: number; send: Send; motionReady: boolean; onMotionReady: () => void }) {
  useEffect(() => {
    if (stage.phase === "rules" && isFieldGame(stage.gameId)) void import("@/components/FieldGame").catch(() => {});
  }, [stage.phase, stage.gameId]);
  const now = useNow(100);
  const def = stageGame(stage);
  const myTeam = stage.teamRanking.find(row => row.teamId === personal.teamId);

  switch (stage.phase) {
    case "lobby":
    case "select":
      return (
        <section className="flex h-full flex-col items-center justify-center gap-3 bg-[radial-gradient(ellipse_at_center,#382779,transparent_70%)] text-center">
          <h2 className="text-2xl font-black">입장 완료!</h2>
          <CharacterShowcase avatar={personal.avatar} base={personal.avatarBase} />
          <strong className="text-xl text-gold">{personal.nickname}</strong>
          <p className="text-mist">{stage.phase === "lobby" ? "곧 게임이 시작돼요." : "진행자가 게임을 고르고 있어요."}</p>
          <p className="text-sm text-cyan-200">캐릭터를 톡 눌러 응원해 보세요!</p>
        </section>
      );
    case "rules":
      if (!def) return null;
      if (isFieldGame(def.id)) {
        return <section className="flex h-full flex-col items-center justify-center-safe gap-4 overflow-y-auto bg-cover bg-center p-5 text-center landscape:gap-2 landscape:p-3"
          style={{ backgroundImage: `linear-gradient(#06162a77,#051429ef 85%),url(/field-${def.id}.svg)` }}>
          <h2 className="text-3xl font-black drop-shadow-lg landscape:text-2xl">{def.name} · {def.durationSec}초</h2>
          <RotatePhone message="휴대폰을 가로로 돌려 주세요" />
          <ol className="grid max-w-3xl gap-3 rounded-2xl border border-white/20 bg-slate-950/70 p-4 text-left text-sm leading-relaxed landscape:grid-cols-3">
            {def.rules.map((rule,i)=><li key={rule}><b className="mr-2 text-cyan-200">0{i+1}</b>{rule}</li>)}
          </ol>
          <p className="text-sm font-bold">{stage.mode === "team" ? "같은 조는 같은 색이에요. 서로 도와주세요!" : "모든 참가자가 같은 경기장에서 겨뤄요."}</p>
        </section>;
      }
      if (def.id === "flight" || def.id === "drive" || def.id==="blaster") {
        const flight=def.id==="flight";
        if(def.id==="blaster")preload("/pulse-sky.webp",{as:"image"});
        const cover=flight?"flight-sky":def.id==="drive"?"drive-coast":"blaster";
        if(!flight)preload("/"+cover+".webp",{as:"image"});
        else for(const name of ["sky","granite","fir"])preload("/flight-"+name+".webp",{as:"image"});
        return <section className="flex h-full flex-col items-center justify-center-safe gap-5 overflow-y-auto bg-cover bg-center p-5 text-center landscape:gap-2 landscape:p-3"
          style={{backgroundImage:`linear-gradient(#05183266,#071732e8 60%),url(/${cover}.webp)`}}>
          <h2 className="text-3xl font-black drop-shadow-lg landscape:text-2xl">{def.name}</h2>
          <RotatePhone message={def.rules[0]} />
          <ol className="grid max-w-3xl gap-3 rounded-2xl border border-white/20 bg-slate-950/65 p-4 text-left text-sm leading-relaxed landscape:grid-cols-3">
            {def.rules.slice(1).map((rule,i)=><li key={rule}><b className="mr-2 text-cyan-200">0{i+1}</b>{rule}</li>)}
          </ol>
        </section>;
      }
      if (def.id === "mole") {
        preload("/mole.webp", { as: "image" });
        preload("/mole-park.webp", { as: "image" });
      }
      return (
        <section className="arcade-stage flex h-full flex-col items-center justify-center-safe gap-4 overflow-y-auto p-5 text-center">
          <GameArt game={def} />
          <h2 className="text-3xl font-black">{def.name}</h2>
          <span className="rounded-full bg-cyan-300/15 px-4 py-1 font-bold text-cyan-100">{def.durationSec}초 · {def.summary}</span>
          <ol className="arcade-rules">{def.rules.map((rule,i) => <li key={rule}><b>{i+1}</b>{rule}</li>)}</ol>
          {(def.input === "shake" || def.input === "tilt") && <MotionPermission sensor={def.input === "tilt" ? "orientation" : "motion"} ready={motionReady} onReady={onMotionReady} />}
        </section>
      );
    case "countdown":
      return (
        <section className="arcade-stage flex h-full flex-col items-center justify-center gap-5">
          {isFieldGame(def?.id) && <RotatePhone message="휴대폰을 가로로 돌려 주세요" />}
          {(def?.id==="flight"||def?.id==="drive"||def?.id==="blaster")&&<RotatePhone message={def.rules[0]}/>}
          <p key={secondsLeft(stage.phaseEndsAt, now, offset)} className="pop text-9xl font-black text-gold">{secondsLeft(stage.phaseEndsAt, now, offset)}</p>
        </section>
      );
    case "playing":
      if (!def || stage.startedAt === null) return null;
      return (
        <GamePad
          avatar={personal.avatar}
          avatarBase={personal.avatarBase}
          key={stage.startedAt}
          def={def}
          seed={stage.seed}
          startedAt={stage.startedAt}
          initialRun={personal.run}
          playerId={personal.playerId}
          offset={offset}
          timeLeft={secondsLeft(stage.phaseEndsAt, now, offset)}
          liveRank={live && { rank: live.rank, ranked: live.ranked }}
          send={send}
        />
      );
    case "result":
      return (
        <section className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <CharacterShowcase avatar={personal.avatar} base={personal.avatarBase} rank={personal.rank} />
          <p className="text-mist">{def?.name} 결과</p>
          {(def?.kind === "territory" || def?.kind === "field") && personal.run?.played &&
            <p className="text-xl font-bold">내 기록 {personal.run.value}점</p>}
          {personal.rank !== null
            ? <p className="text-5xl font-black text-gold">{personal.rank}등 <span className="text-2xl text-mist">/ {personal.ranked}명</span></p>
            : <p className="text-2xl font-bold">이번 게임은 참여하지 않았어요</p>}
          {myTeam && <p className="text-xl">우리 조 {myTeam.rank}등 · +{myTeam.points}점</p>}
          <p className="text-xl">내 누적 {personal.score}점 · 전체 {personal.overallRank}등</p>
        </section>
      );
    case "final": {
      return (
        <section className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
          <CharacterShowcase avatar={personal.avatar} base={personal.avatarBase} rank={personal.overallRank} />
          <h2 className="text-3xl font-black text-gold">수고하셨습니다!</h2>
          <p className="text-mist">행사장 화면에서 최종 순위를 확인하세요.</p>
          {stage.mode === "team" && <p className="text-xl">우리 조 총 {stage.teams.find(team => team.id === personal.teamId)?.score ?? 0}점</p>}
          <p className="text-2xl font-bold">내 순위 {personal.overallRank}등 · {personal.score}점</p>
        </section>
      );
    }
  }
}

type PermissionEvent = { requestPermission?: () => Promise<"granted" | "denied"> };

function MotionPermission({ sensor, ready, onReady }: { sensor: "motion" | "orientation"; ready: boolean; onReady: () => void }) {
  const [message, setMessage] = useState("");
  async function ask() {
    const api = (sensor === "orientation" ? window.DeviceOrientationEvent : window.DeviceMotionEvent) as unknown as PermissionEvent | undefined;
    if (!api) return setMessage("이 폰은 동작 센서를 쓸 수 없어요. 게임 중 버튼을 눌러 주세요.");
    const request = api.requestPermission;
    if (!request) return onReady();
    try {
      if ((await request.call(api)) === "granted") onReady();
      else setMessage("센서가 거부되어 게임 중 버튼을 눌러야 해요.");
    } catch {
      setMessage("센서를 켜지 못했어요. 게임 중 버튼을 눌러 주세요.");
    }
  }
  if (ready) return <p className="font-bold text-gold">센서 준비 완료!</p>;
  return (
    <>
      <button onClick={() => void ask()} className="rounded-xl bg-gold px-6 py-3 font-bold text-night">동작 센서 켜기</button>
      {message && <p className="text-sm text-berry">{message}</p>}
    </>
  );
}
