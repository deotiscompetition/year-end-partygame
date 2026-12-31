"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, CreditCard, LoaderCircle } from "lucide-react";
import { canSaveProgress } from "@/room/storage";

const PRICE = 1000;
const ATTEMPT = "dayPassAttempt";
type Order = { orderId: string; amount: number };
type Approval = Order & { paymentKey: string };
type Ticket = { code: string; expiresAt: number };
type Config = { clientKey: string | null; amount: number; hasOrder: boolean };
type View =
  | { phase: "busy" | "retry" | "unavailable" | "uncertain"; message: string }
  | { phase: "ready"; clientKey: string; message: string }
  | { phase: "issued"; ticket: Ticket };

type TossSDK = {
  ANONYMOUS: string;
  (clientKey: string): {
    payment(options: { customerKey: string }): {
      requestPayment(options: {
        method: "CARD"; amount: { currency: "KRW"; value: number };
        orderId: string; orderName: string; successUrl: string; failUrl: string;
      }): Promise<void>;
    };
  };
};

// 사용자가 결제를 선택한 뒤에만 외부 SDK를 불러온다.
function loadSDK(): Promise<TossSDK> {
  const browser = window as Window & { TossPayments?: TossSDK };
  if (browser.TossPayments) return Promise.resolve(browser.TossPayments);
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://js.tosspayments.com/v2/standard";
    script.referrerPolicy = "no-referrer";
    function fail() {
      clearTimeout(timer);
      script.remove();
      reject(new Error());
    }
    const timer = window.setTimeout(fail, 15000);
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (browser.TossPayments) resolve(browser.TossPayments);
      else fail();
    };
    document.head.append(script);
  });
}

class PaymentError extends Error {
  constructor(readonly status: number) { super(); }
}

async function api<T>(path: "config" | "order" | "confirm" | "recent", body?: object): Promise<T> {
  const response = await fetch("/api/payments/" + path, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    credentials: "same-origin",
    referrerPolicy: "origin",
    keepalive: path === "confirm",
    signal: AbortSignal.timeout(path === "confirm" ? 65000 : path === "recent" ? 35000 : 15000),
  });
  if (!response.ok) throw new PaymentError(response.status);
  return response.json();
}

// 주문 정보와 코드는 저장하지 않는다. 복구 권한은 서버가 HttpOnly 쿠키로 확인한다.
function attempted(mark?: boolean | "confirming") {
  try {
    if (mark === "confirming") sessionStorage.setItem(ATTEMPT, "confirming");
    if (mark === true) sessionStorage.setItem(ATTEMPT, "1");
    if (mark === false) sessionStorage.removeItem(ATTEMPT);
    return sessionStorage.getItem(ATTEMPT);
  } catch {
    return "1";
  }
}

function failure(code: unknown) {
  return code === "PAY_PROCESS_CANCELED" || code === "USER_CANCEL"
    ? "결제를 취소했어요."
    : "결제를 진행하지 못했어요. 잠시 후 다시 시도해 주세요.";
}

function readRedirect(): { approval?: Approval; message?: string } {
  const url = new URL(window.location.href);
  const query = url.searchParams;
  const result = query.get("payment");
  if (!result) return {};
  const orderId = query.get("orderId");
  const paymentKey = query.get("paymentKey");
  const amount = query.get("amount");
  const code = query.get("code");
  for (const param of ["payment", "orderId", "paymentKey", "amount", "code", "message", "paymentType"]) {
    query.delete(param);
  }
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  if (result === "fail") return { message: failure(code) };
  if (result !== "success" || !paymentKey?.trim() || paymentKey.length > 200 || !orderId?.trim() || amount !== String(PRICE)) {
    return { message: "주문 정보나 금액이 올바르지 않아 승인을 요청하지 않았어요." };
  }
  return { approval: { orderId, paymentKey, amount: Number(amount) } };
}

export function TossCheckout({ onIssued, disabled }: { onIssued: (code: string) => void; disabled: boolean }) {
  const [view, setView] = useState<View>({ phase: "busy", message: "결제 정보 확인 중…" });
  const [copy, setCopy] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const pending = useRef<Approval | undefined>(undefined);
  const locked = useRef(false);
  const mounted = useRef(false);
  const issue = useRef(onIssued);
  useLayoutEffect(() => { issue.current = onIssued; }, [onIssued]);

  const check = useCallback(async (message = "", manual = false) => {
    if (locked.current) return;
    locked.current = true;
    const approval = pending.current;
    setView({ phase: "busy", message: approval ? "결제 승인 확인 중…" : "결제 정보 확인 중…" });
    try {
      // 승인 리다이렉트는 설정 조회가 실패해도 즉시 처리한다.
      let config = approval ? null : await api<Config>("config");
      if (approval || manual || config?.hasOrder || attempted()) {
        let ticket: Ticket | { code: null };
        try {
          if (approval) {
            attempted("confirming");
            ticket = await api<Ticket>("confirm", approval);
          } else {
            ticket = await api<Ticket | { code: null }>("recent");
          }
        } catch (error) {
          if (error instanceof PaymentError && [400, 403, 409, 410].includes(error.status)) {
            message = error.status === 410 ? "이전 이용권의 사용 기간이 만료됐어요."
              : "이 주문으로 발급 가능한 이용권을 찾지 못했어요. 결제 내역이 있다면 다시 결제하지 말고 문의해 주세요.";
            ticket = { code: null };
            pending.current = undefined;
            attempted(false);
          } else throw error; // 다른 탭의 최근 주문으로 대체하지 않고 같은 승인 요청만 재시도한다.
        }
        if (!mounted.current) return;
        if (ticket.code === null) {
          if (pending.current) throw new Error();
          if (attempted() === "confirming") {
            setView({ phase:"uncertain", message:"직전 결제의 승인 여부가 아직 확인되지 않았어요. 카드 내역에 결제가 보이면 다시 결제하지 말고 문의해 주세요." });
            return;
          }
          if (manual && !message) message = "이 브라우저의 마지막 주문에서 미사용 이용권을 찾지 못했어요. 결제 내역이 있다면 문의해 주세요.";
        } else {
          if (typeof ticket.code !== "string" || !ticket.code.trim() || !Number.isFinite(ticket.expiresAt)) throw new Error();
          pending.current = undefined;
          if (ticket.expiresAt > Date.now()) {
            attempted(false);
            setView({ phase: "issued", ticket });
            issue.current(ticket.code);
            return;
          }
          message = "이전 이용권의 사용 기간이 만료됐어요.";
        }
        attempted(false);
      }
      config ??= await api<Config>("config");
      if (!mounted.current) return;
      if (!config.clientKey || config.amount !== PRICE) {
        setView({ phase: "unavailable", message: (message ? message + " " : "") + "현재 새 카드 결제는 중단됐어요. 발급받은 코드를 입력할 수 있어요. 카드로 구매한 코드는 방을 만들 때 결제 내역 확인이 필요해요." });
      } else {
        setView({ phase: "ready", clientKey: config.clientKey, message });
      }
    } catch {
      setView({ phase: "retry", message: approval || manual || attempted()
        ? "발급 여부를 확인하지 못했어요. 다시 결제하지 말고 기존 결제 결과를 확인해 주세요."
        : "결제 정보를 불러오지 못했어요. 연결 상태를 확인해 주세요." });
    } finally {
      locked.current = false;
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    // 개발 모드의 효과 재실행에서도 URL 소비와 승인 요청은 한 번만 수행한다.
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const { approval, message } = readRedirect();
      pending.current = approval;
      if (approval || message) container.current?.scrollIntoView?.({ block: "center" });
      void check(message);
    });
    function restore(event: PageTransitionEvent) {
      if (event.persisted) {
        locked.current = false;
        void check();
      }
    }
    window.addEventListener("pageshow", restore);
    return () => {
      active = mounted.current = false;
      window.removeEventListener("pageshow", restore);
    };
  }, [check]);

  async function pay() {
    if (view.phase !== "ready" || locked.current || disabled) return;
    if (!canSaveProgress()) {
      setView({ ...view, message: "결제 전에 브라우저의 사이트 데이터 저장을 허용해 주세요. 진행 권한을 저장할 수 없어요." });
      return;
    }
    locked.current = true;
    setView({ phase: "busy", message: "토스페이먼츠 결제창 여는 중…" });
    try {
      const sdk = await loadSDK();
      if (!mounted.current) return;
      const payment = sdk(view.clientKey).payment({ customerKey: sdk.ANONYMOUS });
      const order = await api<Order>("order", {});
      if (!mounted.current) return;
      if (!order.orderId?.trim() || order.amount !== PRICE) throw new Error();
      attempted(true);
      const redirect = window.location.origin + "/backstage/?payment=";
      await payment.requestPayment({
        method: "CARD",
        amount: { currency: "KRW", value: order.amount },
        orderId: order.orderId,
        orderName: "연말 대항전 1일권",
        successUrl: redirect + "success",
        failUrl: redirect + "fail",
      });
      // 리다이렉트가 완료되기 전에는 추가 주문을 받지 않는다.
    } catch (error) {
      locked.current = false;
      const code = error && typeof error === "object" && "code" in error ? error.code : null;
      setView({ ...view, message: failure(code) });
    }
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopy("코드를 복사했어요.");
    } catch {
      setCopy("코드를 길게 누르거나 선택해 직접 복사해 주세요.");
    }
  }

  const button = "flex w-full items-center justify-center gap-2 rounded-xl bg-[#3182f6] px-3 py-3 font-bold text-white hover:bg-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2";
  return (
    <div ref={container} className="grid min-w-0 gap-2 rounded-xl border border-line bg-night/70 p-3 text-sm" aria-live="polite">
      {view.phase === "issued" ? <>
        <p className="flex items-center gap-1 font-bold text-cyan-200"><Check size={17} />1일권 코드가 입력됐어요</p>
        <div className="flex items-center justify-between gap-2">
          <code className="select-all break-all text-base font-bold tracking-wider text-gold">{view.ticket.code}</code>
          <button type="button" className="flex shrink-0 items-center gap-1 rounded-lg border border-line px-2 py-2" onClick={() => copyCode(view.ticket.code)}>
            <Copy size={14} />복사
          </button>
        </div>
        {copy && <p>{copy}</p>}
        <p className="text-mist">방 1개 · 한국 시간 {new Date(view.ticket.expiresAt).toLocaleString("ko-KR", {
          timeZone: "Asia/Seoul", dateStyle: "medium", timeStyle: "short",
        })}까지</p>
      </> : <>
        {view.message && <p className="flex items-center gap-2 text-mist">
          {view.phase === "busy" && <LoaderCircle size={16} className="motion-safe:animate-spin" />}{view.message}
        </p>}
        {view.phase === "ready" && <>
          <p className="text-mist">결제 승인 시점부터 24시간 · 방 1개</p>
          <button type="button" className={button + " disabled:opacity-50"} disabled={disabled} onClick={pay}><CreditCard size={18} />1,000원 카드 결제</button>
        </>}
        {(view.phase === "retry" || view.phase === "uncertain") && <button type="button" className={button} onClick={() => check()}>다시 확인하기</button>}
        {view.phase === "uncertain" && <button type="button" className="min-h-11 text-mist underline" onClick={() => {
          attempted(false);
          void check();
        }}>카드 승인 내역이 없음을 확인했어요</button>}
        {(view.phase === "ready" || view.phase === "unavailable") && <button type="button" className="min-h-11 font-bold text-cyan-200 underline underline-offset-4" onClick={() => check("", true)}>최근 결제 이용권 찾기</button>}
      </>}
    </div>
  );
}
