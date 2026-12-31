"use client";

import { AvatarArt } from "./AvatarArt";
import { Shield, ChevronsRight, BrickWall, TriangleAlert, PackageOpen } from "lucide-react";

import dynamic from "next/dynamic";
import { useCallback, useEffect } from "react";
import type { TagFrame } from "@/game/tag";
import { secondsLeft, useNow, type useRoom } from "@/room/useRoom";

const equipment = {
  shield: { label:"방패", Icon:Shield, color:"#61faff" },
  speed: { label:"스피드", Icon:ChevronsRight, color:"#ffcf45" },
  wall: { label:"벽 설치", Icon:BrickWall, color:"#ff9772" },
  trap: { label:"둔화 덫", Icon:TriangleAlert, color:"#eb9aff" },
};

const TagCourt = dynamic(() => import("./TagArena").then(module => module.TagArena), {
  ssr: false,
  loading: () => <p role="status" className="p-4 text-center">경기장 준비 중…</p>,
});

const Survival = dynamic(() => import("./SurvivalArena").then(m => m.SurvivalArena), { ssr: false });
const Water = dynamic(() => import("./WaterArena").then(m => m.WaterArena), { ssr: false });
const Blaster=dynamic(()=>import("./BlasterArena").then(m=>m.BlasterArena),{ssr:false});
const Drive = dynamic(() => import("./DriveArena").then(m => m.DriveArena), { ssr: false });

const Relay = dynamic(() => import("./RelayArena").then(m => m.RelayArena), { ssr: false });
const Trail = dynamic(() => import("./TrailArena").then(m => m.TrailArena), { ssr: false });
const Field = dynamic(() => import("./FieldGame").then(m => m.FieldGame), {
  ssr: false, loading: () => <p role="status" className="p-5">3D 경기장 준비 중…</p>,
});

export function TagView({ frame, looks, offset, end }: Pick<GameProps, "frame" | "looks" | "offset" | "end">) {
  if (!frame) return null;
  if ("field" in frame) return <Field frame={frame} looks={looks} />;
  if ("blaster" in frame) return <Blaster frame={frame} looks={looks}/>;
  if ("relay" in frame) return <Relay frame={frame} looks={looks} offset={offset} end={end} />;
  if ("trail" in frame) return <Trail frame={frame} looks={looks} offset={offset} end={end} />;
  if ("survival" in frame) return <Survival frame={frame} looks={looks} />;
  if ("size" in frame) return <Water frame={frame} looks={looks} />;
  if ("road" in frame) return <Drive frame={frame} looks={looks} end={end} offset={offset} />;
  return <TagCourt frame={frame} looks={looks} />;
}

export function TagGame({ looks, frame, playerId, send, end, offset, startedAt, teamName }: GameProps) {
  const now = useNow();
  const aim=useCallback((angle:number,fire:boolean)=>send({t:"blasterAim",angle,fire}),[send]);
  const fly = useCallback((x:number,y:number)=>send({t:"flightStick",x,y}),[send]);
  const move = useCallback((x: number, y: number) => send({ t: "tagMove", x, y }), [send]);
  const drop = useCallback(() => send({ t: "waterDrop" }), [send]);
  const block = useCallback((active: boolean) => send({ t: "waterBlock", active }), [send]);
  if (!frame) return <p className="p-5 text-center">경기장 연결 중…</p>;
  if ("field" in frame) return <Field frame={frame} looks={looks} playerId={playerId} send={send}
    startedAt={startedAt} teamName={teamName} left={secondsLeft(end, now, offset)} />;
  if ("blaster" in frame) return <div className="relative h-full">
    <Blaster frame={frame} looks={looks} playerId={playerId} onMove={move} onAim={aim}/>
    <span className="pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 rounded-full bg-slate-950/80 px-3 py-1 text-sm font-bold text-white">{secondsLeft(end,now,offset)}초</span>
  </div>;
  if ("relay" in frame) return <Relay frame={frame} looks={looks} offset={offset} playerId={playerId} end={end} send={send} />;
  if ("trail" in frame) return <Trail frame={frame} looks={looks} offset={offset} playerId={playerId} end={end} send={send} />;
  if ("size" in frame || "road" in frame) return <div className="relative flex h-full flex-col">
    <div className={"road" in frame ? "pointer-events-none flex justify-between px-4 py-2 font-bold landscape:absolute landscape:left-1/2 landscape:top-2 landscape:z-[130] landscape:-translate-x-1/2 landscape:rounded-full landscape:bg-slate-950/85 landscape:px-3 landscape:py-1 landscape:text-sm landscape:[&>span:first-child]:hidden" : "flex justify-between px-4 py-2 font-bold"}><span>{"survival" in frame ? ({wall:"밀려오는 벽",lava:"바닥이 용암",zombie:"좀비 감염"})[frame.survival] : "size" in frame ? "물풍선 배틀" : frame.flight ? "스카이 윙스" : "코스타 드라이브"}</span><span className="text-gold">{secondsLeft(end, now, offset)}초</span></div>
    <div className="min-h-0 flex-1">{"survival" in frame ? <Survival frame={frame} looks={looks} playerId={playerId} onMove={move} /> : "size" in frame ? <Water frame={frame} looks={looks} playerId={playerId} onMove={move} onDrop={drop} onBlock={block} /> : <Drive frame={frame} looks={looks} end={end} offset={offset} playerId={playerId} onMove={frame.flight?fly:move} onAction={action=>send({t:"driveAction",action})} />}</div>
  </div>;
  return <Chase {...{frame, looks, playerId, send, end, offset}} />;
}

type GameProps = {
  startedAt?: number | null;
  teamName?: string;
  looks: ReturnType<typeof useRoom>["tagLooks"];
  frame: ReturnType<typeof useRoom>["tag"];
  playerId: string;
  send: ReturnType<typeof useRoom>["send"];
  end: number | null;
  offset: number;
};

function Chase({frame, looks, playerId, send, end, offset}: Omit<GameProps, "frame"> & {frame: TagFrame}) {
  const now = useNow();
  const move = useCallback((x: number, y: number) => {
    send({ t: "tagMove", x, y });
  }, [send]);
  const activate = useCallback(() => send({t:"tagItem"}), [send]);
  const dash = useCallback(() => send({t:"tagDash"}), [send]);
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || !["Space","KeyE"].includes(e.code)) return;
      e.preventDefault();
      if (!e.repeat) {
        if (e.code === "KeyE") activate();
        else dash();
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [activate,dash]);
  const me = frame?.players.find(player => player.id === playerId);
  const it = frame?.players.find(player => player.it);
  const distance = (p: {x:number; y:number}) => me ? Math.hypot(p.x - me.x, p.y - me.y) : Infinity;
  const rival = me?.it
    ? frame?.players.filter(p => !p.it).sort((a, b) => distance(a) - distance(b))[0]
    : it;
  const gap = rival ? distance(rival) : Infinity;
  const danger = gap < 8;
  const held = me?.item && equipment[me.item];
  const pickup = me && !held ? frame.items.reduce<TagFrame["items"][number] | undefined>(
    (a,b) => !a || distance(b) < distance(a) ? b : a, undefined) : undefined;
  const Icon = held ? held.Icon : PackageOpen;
  const frozen = !!me?.freezeMs;
  const effects = me && [["방패",me.shieldMs],["가속",me.speedMs],["둔화",me.slowMs]] as const;
  return (
    <div className="relative flex h-full flex-col">
      {me && rival && <div className={`pointer-events-none absolute inset-0 z-10 ${danger ? "shadow-[inset_0_0_45px_#ff254fa6] motion-safe:animate-pulse" : ""}`}>
        <div className={`absolute top-11 left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-sm font-bold ${danger ? "bg-rose-600" : "bg-slate-950/85"}`}>
          <span style={{transform: `rotate(${Math.atan2(rival.y-me.y,rival.x-me.x)}rad)`}}>➤</span>
          {me.it ? "추격" : danger ? "술래 접근!" : "술래"} {gap.toFixed(1)}m
        </div>
      </div>}
      <div className="flex items-center justify-between gap-2 px-4 py-2 font-bold tabular-nums">
        <span className={me?.it ? "text-berry" : "text-cyan-200"}>
          {!me ? "연결 중…" : frame.players.length === 1 ? "혼자 연습 중" : frozen ? `⚡ 감전 ${(Math.ceil(me.freezeMs/100)/10).toFixed(1)}초` : me.it ? "내가 술래! 잡으세요" : "술래를 피하세요"}
        </span>
        <span>도망 {(me?.score ?? 0).toFixed(1)}초</span>
        <span className="text-gold">{secondsLeft(end, now, offset)}초</span>
      </div>
      <div className="hidden h-[13dvh] max-h-40 shrink-0 items-center justify-center gap-3 pt-5 bg-[radial-gradient(ellipse_at_center,#49298b,#151533_78%)] [@media(max-aspect-ratio:3/5)_and_(min-height:600px)]:flex">
        {[me, rival].map((actor, index) => actor && (
          <div key={actor.id} className="flex items-center gap-3">
            {index === 1 && <span className="text-xl font-black italic text-gold">VS</span>}
            <div className="flex flex-col items-center">
              <AvatarArt avatar={looks[actor.id]?.avatar ?? null} base={looks[actor.id]?.avatarBase} className="size-[min(8dvh,23vw,100px)]" />
              <span className={`max-w-[36vw] truncate rounded-full px-3 py-1 text-xs font-bold ${actor.it ? "bg-rose-600" : "bg-cyan-300 text-night"}`}>
                {actor.it ? "술래" : "도망자"} · {index ? actor.name : "나"}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-[min(22dvh,126px)] left-1/2 z-10 flex -translate-x-1/2 gap-1 whitespace-nowrap text-xs font-bold">
        {effects?.map(([name,ms])=>ms>0 && <span key={name} className="rounded-full bg-slate-950/85 px-2 py-1 text-white">{name} {(Math.ceil(ms/100)/10).toFixed(1)}초</span>)}
      </div>
      <button type="button" aria-label={held ? held.label+" 사용" : "빈 아이템 칸"} aria-keyshortcuts="E"
        disabled={!held || frozen} style={{borderColor:held ? held.color : "#6880a9",color:held ? held.color : "#a6b4cf"}}
        className="absolute bottom-6 left-1/2 z-20 grid size-[min(22vw,16dvh,90px)] -translate-x-1/2 touch-none place-content-center justify-items-center rounded-3xl border-2 bg-slate-900 text-xs font-black shadow-[0_4px_#090f22] active:translate-y-1 landscape:left-auto landscape:right-[25%] landscape:translate-x-0"
        onPointerDown={e=>{if(e.button===0) activate();}} onClick={e=>{if(e.detail===0) activate();}}>
        {me && pickup ? <>
          <span className="flex gap-1 text-sm text-snow"><span style={{transform:`rotate(${Math.atan2(pickup.y-me.y,pickup.x-me.x)}rad)`}}>➤</span>{Math.ceil(distance(pickup))}m</span>
          <span style={{color:equipment[pickup.kind].color}}>{equipment[pickup.kind].label}</span>
          <span className="text-[10px]">주우러 가기</span>
        </> : <>
          <Icon size={22} aria-hidden />
          <span>{held ? held.label : "아이템"}</span>
        </>}
        {held && <span className="text-[10px] text-white">사용 · E</span>}
      </button>
      <button type="button" aria-label="대시" aria-keyshortcuts="Space" disabled={frozen || !!me?.dashMs}
        className="absolute right-[9%] bottom-6 z-20 grid size-[min(22vw,16dvh,90px)] touch-none place-content-center rounded-full border-2 border-amber-100 bg-linear-to-b from-amber-300 to-orange-600 text-center font-black text-slate-950 shadow-[0_5px_0_#af3a23] active:translate-y-1 disabled:from-slate-600 disabled:to-slate-900 disabled:text-white disabled:shadow-none"
        onPointerDown={e => { if(e.button===0) dash(); }} onClick={e=>{ if(e.detail===0) dash(); }}>
        <span className="text-xl">🏃</span>{frozen ? "정지" : me?.dashMs ? me.dashMs > 3850 ? "질주!" : (me.dashMs/1000).toFixed(1)+"초" : "대시"}
      </button>
      <div className="min-h-0 flex-1"><TagCourt looks={looks} frame={frame} playerId={playerId} onMove={move} /></div>
    </div>
  );
}
