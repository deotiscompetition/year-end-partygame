"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClientMessage, ServerMessage, StageView, TagLooks } from "@/game/protocol";
import type { ArenaFrame } from "@/game/arena";
import { decodeArena, type ArenaPacket } from "@/game/arenaWire";
import { isArena, isFieldGame } from "@/game/engine";

function socketUrl(code: string): string {
  const { protocol, hostname, host } = window.location;
  const scheme = protocol === "https:" ? "wss:" : "ws:";
  // 개발 중에는 Next가 아니라 Worker 포트로 바로 연결합니다.
  const port = process.env.NEXT_PUBLIC_GAME_API_PORT;
  return `${scheme}//${port ? `${hostname}:${port}` : host}/api/rooms/${code}/ws`;
}

type Options = {
  code: string;
  /** 연결될 때마다 보낼 인증 메시지. 없으면 아무것도 보내지 않습니다. */
  hello: () => ClientMessage | null;
  onMessage?: (message: ServerMessage) => void;
};

/** 이만큼 연달아 실패하면 재접속을 멈춥니다(약 2분). 켜 둔 탭이 요청을 계속 만들지 않게 합니다. */
const MAX_RETRIES = 20;
const RESPONSE_TIMEOUT = 15000;
export type ConnectionEnd = "closed" | "lost" | "replaced" | "kicked" | "attempts";

export function useRoom({ code, hello, onMessage }: Options) {
  const [connected, setConnected] = useState(false);
  const [ended, setEnded] = useState<ConnectionEnd | null>(null);
  const [session, setSession] = useState(0);
  const [stage, setStage] = useState<StageView | null>(null);
  const [tag, setTag] = useState<ArenaFrame | null>(null);
  const [tagLooks, setTagLooks] = useState<TagLooks>({});
  const [offset, setOffset] = useState(0);
  const socketRef = useRef<WebSocket | null>(null);
  const [joining, setJoining] = useState(false);
  const joinLock = useRef(false);
  const replyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const handlers = useRef({ hello, onMessage });
  useEffect(() => {
    handlers.current = { hello, onMessage };
  });

  useEffect(() => {
    if (!code) return;
    let closed = false;
    let current: WebSocket;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout>;
    let best = -Infinity;
    let tagStart: number | null = null;
    function resetTag(startedAt: number | null) {
      tagStart = startedAt;
      setTag(null);
      setTagLooks({});
    }
    function open() {
      const socket = new WebSocket(socketUrl(code) + "?arena=1");
      current = socket;
      let resuming = false;
      let terminal = false;
      function ready() {
        clearTimeout(replyTimer.current);
        retry = 0;
        resuming = false;
        socketRef.current = socket;
        setConnected(true);
      }
      socket.onopen = () => {
        if (closed) return;
        resetTag(null);
        const message = handlers.current.hello();
        // 복귀 시 personal → stage를 모두 받은 뒤에만 새 경기 입력을 허용한다.
        resuming = message?.t === "resume";
        if (!resuming) ready();
        else replyTimer.current = setTimeout(() => socket.close(1000, "timeout"), RESPONSE_TIMEOUT);
        if (message) socket.send(JSON.stringify(message));
      };
      socket.onmessage = event => {
        if (closed || terminal) return;
        const wire = JSON.parse(String(event.data)) as ServerMessage | ArenaPacket;
        const message = wire.t === "arena1" ? decodeArena(wire) : wire;
        if (resuming && (message.t === "stage" || (message.t === "error" && message.code === "BAD_TOKEN"))) ready();
        if (message.t === "entered" || message.t === "joined" || message.t === "error") {
          clearTimeout(replyTimer.current);
          joinLock.current = false;
          setJoining(false);
        }
        if (message.t === "tag" || message.t === "tagLooks") {
          if (message.startedAt !== tagStart) return;
          if (message.t === "tag") setTag(message.frame);
          else setTagLooks(current => ({ ...current, ...message.looks }));
        }
        if (message.t === "stage") {
          const { gameId, phase, startedAt } = message.stage;
          const playing3D = isFieldGame(gameId) || (message.stage.mode === "solo" && isArena(gameId));
          const next = playing3D && phase === "playing" ? startedAt : null;
          if (tagStart !== next) resetTag(next);
          setStage(message.stage);
          // 지연이 가장 작았던 메시지가 서버 시각에 가장 가깝습니다.
          const measured = message.now - Date.now();
          if (measured > best) {
            best = measured;
            setOffset(measured);
          }
        }
        if (message.t === "error" && ["CLOSED", "KICKED", "TOO_MANY_ATTEMPTS"].includes(message.code)) {
          terminal = true;
          socketRef.current = null;
          setConnected(false);
          setEnded(message.code === "CLOSED" ? "closed" : message.code === "KICKED" ? "kicked" : "attempts");
        }
        handlers.current.onMessage?.(message);
      };
      socket.onclose = event => {
        if (closed) return;
        clearTimeout(replyTimer.current);
        socketRef.current = null;
        joinLock.current = false;
        setJoining(false);
        resetTag(null);
        setConnected(false);
        if (terminal) return;
        if (event.code === 4001) return setEnded("replaced");
        if (event.code === 4002) return setEnded("kicked");
        if (event.code === 4003) return setEnded("attempts");
        if (event.code === 1000) return setEnded(event.reason === "closed" ? "closed" : "lost");
        if (retry >= MAX_RETRIES) {
          setEnded("lost");
          return;
        }
        // 많은 폰이 한꺼번에 재접속하지 않도록 간격을 흩어 놓습니다.
        const wait = Math.min(8000, 500 * 2 ** retry) * (0.5 + Math.random());
        retry += 1;
        timer = setTimeout(open, wait);
      };
    }
    open();
    return () => {
      closed = true;
      clearTimeout(timer);
      clearTimeout(replyTimer.current);
      socketRef.current = null;
      current.close();
    };
  }, [code, session]);

  const reconnect = useCallback(() => {
    setEnded(null);
    setSession(value => value + 1);
  }, []);

  const send = useCallback((message: ClientMessage) => {
    const socket = socketRef.current;
    if (socket?.readyState !== WebSocket.OPEN) return false;
    if (message.t === "enter" || message.t === "join") {
      if (joinLock.current) return false;
      joinLock.current = true;
      setJoining(true);
      replyTimer.current = setTimeout(() => socket.close(1000, "timeout"), RESPONSE_TIMEOUT);
    }
    socket.send(JSON.stringify(message));
    return true;
  }, []);

  return { connected, joining, stage, tag, tagLooks, offset, send, ended, reconnect };
}

/** 화면 타이머용. 주기적으로 현재 시각을 갱신합니다. */
export function useNow(intervalMs = 200): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function secondsLeft(endsAt: number | null, now: number, offset: number): number {
  return endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - (now + offset)) / 1000));
}
