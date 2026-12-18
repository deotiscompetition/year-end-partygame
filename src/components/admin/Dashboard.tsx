"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { TossCheckout } from "./TossCheckout";
import { PHASE_LABELS } from "@/components/shared";
import catalog from "@/content/games.json";
import type { GameMode, RoomEntry } from "@/game/protocol";
import { loadFreeRoom, saveFreeRoom, saveAdmin } from "@/room/storage";
import { useNow } from "@/room/useRoom";

const REFRESH_MS = 30000;
/** 자동 갱신은 15분 뒤 멈춥니다. 켜 둔 탭이 요청을 계속 만들지 않게 합니다. */
const MAX_AUTO_REFRESH = 30;
const ERRORS: Record<string, string> = {
  PAYMENT_UNAVAILABLE: "결제 내역을 확인하지 못했어요. 잠시 후 다시 시도하세요.",
  PAYMENT_REQUIRED: "결제 확인을 먼저 완료해 주세요.",
  DAILY_LIMIT: "같은 브라우저 정보로 오늘 이미 방을 만들었어요. 한국 시간 자정 이후 다시 이용해 주세요.",
  BAD_PASSWORD: "비밀번호가 맞지 않아요.",
  RATE_LIMITED: "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.",
  ADMIN_PASSWORD_NOT_SET: "서버에 관리자 비밀번호가 등록되지 않았어요.",
  TICKET_INVALID: "이용권 코드가 만료됐거나 이미 사용되었어요.",
};
const field = "rounded-lg border border-line bg-night px-3 py-2 text-base text-snow";
const panel = "rounded-2xl border border-line bg-panel p-5";
const button = "rounded-lg bg-gold px-4 py-2 font-bold text-night disabled:opacity-50";
const quiet = "rounded-lg border border-line px-4 py-2 font-bold";

async function post<T>(path: string, body: object): Promise<T> {
  const response = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(ERRORS[data.error ?? ""] ?? "요청을 처리하지 못했어요.");
  return data;
}

const noSubscribe = () => () => {};
export function Dashboard() {
  const recent = useSyncExternalStore(noSubscribe, loadFreeRoom, () => null);
  // 비밀번호는 저장하지 않습니다. 새로고침하면 다시 입력합니다.
  const [password, setPassword] = useState("");
  const [rooms, setRooms] = useState<RoomEntry[] | null>(null);
  const [passes, setPasses] = useState<RoomPassView[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await post<{ rooms: RoomEntry[]; passes: RoomPassView[] }>("/api/dashboard", { password });
      setRooms(data.rooms);
      setPasses(data.passes ?? []);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "서버에 연결하지 못했어요.");
    }
  }, [password]);

  async function login(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    await load();
    setBusy(false);
  }

  if (!rooms) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 p-6">
        <header>
          <h1 className="text-4xl font-black text-gold">{catalog.site.name}</h1>
          <p className="mt-2 text-mist">{catalog.site.tagline}</p>
        </header>
        {recent && <a className="text-center font-bold text-cyan-200 underline" href={`/backstage/?room=${recent}`}>최근 방으로 돌아가기 · {recent} (만료 전까지)</a>}
        <TicketRoomForm free />
        <div id="day-pass"><TicketRoomForm /></div>
        <details><summary className="mb-3 cursor-pointer text-mist">슈퍼 관리자 로그인</summary>
        <form onSubmit={login} className={`${panel} flex flex-col gap-3`}>
          <h2 className="text-lg font-bold">슈퍼 관리자 대시보드</h2>
          <label className="flex flex-col gap-1 text-sm text-mist">
            관리자 비밀번호
            <input type="password" required autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} className={field} />
          </label>
          {error && <p role="alert" className="text-sm text-berry">{error}</p>}
          <button disabled={busy} className="rounded-lg bg-gold py-3 font-bold text-night disabled:opacity-50">{busy ? "확인 중…" : "슈퍼 관리자 로그인"}</button>
        </form>
        </details>
        <p className="text-center text-sm text-mist">참가자는 행사장 화면의 QR을 폰 카메라로 찍어 주세요.</p>
      </main>
    );
  }
  return <RoomList rooms={rooms} passes={passes} password={password} error={error} onRefresh={load} />;
}

type RoomPassView = { id: string; issuedAt: number; expiresAt: number; redeemedAt: number | null; roomCode: string | null; revokedAt: number | null };

function TicketRoomForm({ free = false }: { free?: boolean }) {
  const router = useRouter();
  const [ticketCode, setTicketCode] = useState("");
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<GameMode>("team");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function create(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const room = await post<{ code: string; adminToken: string }>("/api/rooms", free ? { free, title, mode } : { ticketCode, title, mode });
      saveAdmin(room.code, room.adminToken);
      saveFreeRoom(room.code);
      router.push(`/backstage/?room=${room.code}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "방을 만들지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={create} className={`${panel} flex flex-col gap-3`}>
      {free ? <>
        <h2 className="text-xl font-black text-gold">무료 체험 · 10분</h2>
        <p className="text-sm leading-6 text-mist">{catalog.site.freeInfo}</p>
      </> : <>
      <h2 className="text-lg font-bold">1일 이용권으로 방 만들기</h2>
      <p className="text-sm text-mist">{catalog.site.passInfo}</p>
      <TossCheckout onIssued={setTicketCode} />
      <a className="text-sm font-bold text-cyan-200 underline" href={`mailto:${catalog.site.contactEmail}?subject=${encodeURIComponent("연말 대항전 1일권 구매 문의")}`}>1일권 구매 및 결제 문의</a>
      <label className="flex flex-col gap-1 text-sm text-mist">이용권 코드<input required maxLength={12} value={ticketCode} onChange={event => setTicketCode(event.target.value.toUpperCase())} className={field} /></label>
      </>}
      <label className="flex flex-col gap-1 text-sm text-mist">방 이름<input maxLength={30} value={title} onChange={event => setTitle(event.target.value)} placeholder="예: 행사 게임" className={field} /></label>
      <fieldset className="flex gap-4 text-sm text-mist"><legend>진행 방식</legend><label className="flex items-center gap-2"><input type="radio" checked={mode === "team"} onChange={() => setMode("team")} />조 대항전</label><label className="flex items-center gap-2"><input type="radio" checked={mode === "solo"} onChange={() => setMode("solo")} />개인전</label></fieldset>
      {error && <p role="alert" className="text-sm text-berry">{error}</p>}
      <button disabled={busy || (!free && !ticketCode.trim())} className="rounded-lg bg-gold py-3 font-bold text-night disabled:opacity-50">{busy ? "만드는 중…" : free ? "무료로 방 만들기" : "이용권으로 방 만들기"}</button>
    </form>
  );
}

function RoomList({ rooms, passes, password, error, onRefresh }: { rooms: RoomEntry[]; passes: RoomPassView[]; password: string; error: string; onRefresh: () => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<GameMode>("team");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [autoPaused, setAutoPaused] = useState(false);
  const [autoSession, setAutoSession] = useState(0);

  useEffect(() => {
    let count = 0;
    const id = setInterval(() => {
      if (document.hidden) return;
      count += 1;
      if (count > MAX_AUTO_REFRESH) {
        setAutoPaused(true);
        clearInterval(id);
        return;
      }
      void onRefresh();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [onRefresh, autoSession]);

  function refreshNow() {
    setAutoPaused(false);
    setAutoSession(value => value + 1);
    void onRefresh();
  }

  async function closeRoom(room: RoomEntry) {
    if (!window.confirm(`방 ${room.code}(${room.title})을 닫을까요?\n접속이 모두 끊기고 통계와 개인 순위도 삭제됩니다.`)) return;
    setCreateError("");
    try {
      await post(`/api/rooms/${room.code}/close`, { password });
      await onRefresh();
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "방을 닫지 못했어요.");
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    setCreateError("");
    try {
      const room = await post<{ code: string; adminToken: string }>("/api/rooms", { password, title, mode });
      saveAdmin(room.code, room.adminToken);
      setTitle("");
      await onRefresh();
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "방을 만들지 못했어요.");
    } finally {
      setCreating(false);
    }
  }

  const stats = [
    { label: "생성된 방", value: rooms.length },
    { label: "진행 중인 방", value: rooms.filter(room => room.phase !== "final" && room.phase !== "lobby").length },
    { label: "참가자 합계", value: rooms.reduce((sum, room) => sum + room.players, 0) },
    { label: "완료한 라운드", value: rooms.reduce((sum, room) => sum + room.rounds, 0) },
  ];

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-4 p-4">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-black text-gold">관리자 대시보드</h1>
        <button onClick={refreshNow} className="rounded-lg border border-line px-3 py-1 text-sm">새로고침</button>
      </header>
      {error && <p role="alert" className="rounded-lg bg-berry/20 p-3 text-sm">{error}</p>}
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(stat => (
          <li key={stat.label} className={panel}>
            <p className="text-sm text-mist">{stat.label}</p>
            <p className="text-4xl font-black tabular-nums">{stat.value}</p>
          </li>
        ))}
      </ul>
      <form onSubmit={create} className={`${panel} flex flex-wrap items-end gap-3`}>
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm text-mist">
          새 방 이름
          <input maxLength={30} value={title} onChange={event => setTitle(event.target.value)} placeholder="예: 2026 송년회" className={field} />
        </label>
        <fieldset className="flex flex-col gap-1 text-sm text-mist">
          <legend>진행 방식</legend>
          <div className="flex gap-4">
            <label className="flex items-center gap-2"><input type="radio" name="new-room-mode" checked={mode === "team"} onChange={() => setMode("team")} />조 대항전</label>
            <label className="flex items-center gap-2"><input type="radio" name="new-room-mode" checked={mode === "solo"} onChange={() => setMode("solo")} />개인전</label>
          </div>
        </fieldset>
        <button disabled={creating} className="rounded-lg bg-gold px-5 py-2.5 font-bold text-night disabled:opacity-50">{creating ? "만드는 중…" : "방 만들기"}</button>
        {createError && <p role="alert" className="w-full text-sm text-berry">{createError}</p>}
      </form>
      <section className={`${panel} overflow-x-auto`}>
        <h2 className="mb-3 font-bold">방 목록</h2>
        {rooms.length === 0 ? <p className="text-mist">아직 만든 방이 없어요.</p> : (
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-mist">
              <tr>
                {["코드", "이름", "상태", "참가자", "방식", "라운드", "만든 시각", "종료 예정", "열기"].map(label => <th key={label} scope="col" className="py-2 pr-3 font-normal">{label}</th>)}
              </tr>
            </thead>
            <tbody>
              {rooms.map(room => (
                <tr key={room.code} className="border-t border-line">
                  <td className="py-2 pr-3 font-mono font-bold">{room.code}</td>
                  <td className="py-2 pr-3">{room.title}</td>
                  <td className="py-2 pr-3">{PHASE_LABELS[room.phase]}</td>
                  <td className="py-2 pr-3 tabular-nums">{room.players}명</td>
                  <td className="py-2 pr-3 tabular-nums">{room.mode === "solo" ? "개인전" : `${room.teams}개 조`}</td>
                  <td className="py-2 pr-3 tabular-nums">{room.rounds}</td>
                  <td className="py-2 pr-3 text-mist">{new Date(room.createdAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="py-2 pr-3 text-gold">{new Date(room.expiresAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="flex gap-2 py-2">
                    <a href={`/backstage/?room=${room.code}`} target="_blank" rel="noreferrer" onClick={() => saveAdmin(room.code, room.adminToken)} className="rounded border border-gold px-2 py-0.5 font-bold text-gold">관리</a>
                    <a href={`/screen/?room=${room.code}&key=${room.screenKey}&view=welcome`} target="_blank" rel="noreferrer" className="rounded border border-line px-2 py-0.5">전광판</a>
                    <a href={`/screen/?room=${room.code}&key=${room.screenKey}`} target="_blank" rel="noreferrer" className="rounded border border-line px-2 py-0.5">게임 화면</a>
                    <button onClick={() => void closeRoom(room)} className="rounded border border-berry px-2 py-0.5 text-berry">닫기</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-xs text-mist">
          일반 방은 개설 후 10분, 1일권 방은 결제 승인·발급 후 24시간에 자동으로 닫힙니다. 진행 중에도 통계가 삭제되므로 종료 전에 확인하세요.{" "}
          {autoPaused ? <b className="text-gold">자동 갱신을 멈췄어요. 새로고침을 누르면 다시 시작해요.</b> : "목록은 이 탭을 보는 동안 30초마다 갱신돼요(15분 후 멈춤)."}
        </p>
      </section>
      <PassManager passes={passes} password={password} onRefresh={onRefresh} />
    </main>
  );
}

function PassManager({ passes, password, onRefresh }: { passes: RoomPassView[]; password: string; onRefresh: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [issuedCode, setIssuedCode] = useState("");
  const [error, setError] = useState("");
  const now = useNow();

  async function issue() {
    if (!confirmed || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await post<{ code: string }>("/api/tickets", { password, paymentConfirmed: confirmed });
      setConfirmed(false);
      setIssuedCode(result.code);
      await onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "이용권을 발급하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(pass: RoomPassView) {
    try {
      await post(`/api/tickets/${pass.id}/revoke`, { password });
      await onRefresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "이용권을 취소하지 못했어요.");
    }
  }

  const status = (pass: RoomPassView) => pass.redeemedAt ? `사용 완료${pass.roomCode ? ` · 방 ${pass.roomCode}` : ""}` : pass.revokedAt ? "취소됨" : pass.expiresAt <= now ? "만료됨" : "사용 가능";

  return (
    <section className={`${panel} flex flex-col gap-3`}>
      <div className="flex flex-wrap items-center gap-3"><h2 className="flex-1 font-bold">1일 이용권</h2><button disabled={busy || !confirmed} onClick={() => void issue()} className={button}>{busy ? "발급 중…" : "이용권 발급"}</button></div>
      <p className="text-sm text-mist">토스 결제는 자동으로 발급됩니다. 별도 수동 발급 시 결제를 확인하세요. 방은 이용권 만료 시 함께 종료됩니다.</p>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={busy} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} />이번 주문의 결제 완료를 확인했습니다.</label>
      {issuedCode && <div className="rounded-lg border border-gold p-3"><p className="text-sm text-mist">새 코드입니다. 이 화면을 나가면 다시 볼 수 없으니 지금 복사해 전달하세요.</p><div className="mt-2 flex items-center gap-2"><code className="flex-1 break-all text-lg font-black tracking-widest text-gold">{issuedCode}</code><button onClick={() => void navigator.clipboard.writeText(issuedCode)} className={quiet}>복사</button></div></div>}
      {error && <p role="alert" className="text-sm text-berry">{error}</p>}
      <ul className="divide-y divide-line">
        {passes.map(pass => <li key={pass.id} className="flex flex-wrap items-center gap-2 py-2 text-sm"><span className="flex-1">발급 {new Date(pass.issuedAt).toLocaleString("ko-KR")} · 코드 기한 {new Date(pass.expiresAt).toLocaleString("ko-KR")}</span><b>{status(pass)}</b>{!pass.redeemedAt && !pass.revokedAt && pass.expiresAt > now && <button onClick={() => void revoke(pass)} className="rounded border border-berry px-2 py-1 text-berry">취소</button>}</li>)}
      </ul>
    </section>
  );
}
