"use client";

import { Maximize, Minimize } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import css from "./GameViewport.module.css";

type SafariDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type Surface = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export function GameViewport({ header, children, playing, preparing, wide, connected }: {
  header: ReactNode;
  children: ReactNode;
  playing: boolean;
  preparing: boolean;
  wide: boolean;
  connected: boolean;
}) {
  const surface = useRef<Surface>(null);
  const [native, setNative] = useState(false);
  const [compact, setCompact] = useState(false);
  const [notice, setNotice] = useState("");
  const busy = useRef(false);
  const active = native || compact;

  useEffect(() => {
    const doc = document as SafariDocument;
    function sync() {
      const current = doc.fullscreenElement ?? doc.webkitFullscreenElement;
      setNative(!!current && current === surface.current);
      setCompact(false);
      setNotice("");
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") { setCompact(false); setNotice(""); }
    }
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3700);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function toggle() {
    const node = surface.current;
    if (!node || busy.current) return;
    const doc = document as SafariDocument;
    if (compact) { setCompact(false); setNotice(""); return; }
    busy.current = true;
    try {
      if (native) {
        if (doc.exitFullscreen) await doc.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } else if (doc.fullscreenEnabled && node.requestFullscreen) {
        await node.requestFullscreen({ navigationUI: "hide" });
      } else if (doc.webkitFullscreenEnabled && node.webkitRequestFullscreen) {
        await node.webkitRequestFullscreen();
      } else {
        throw new Error("Fullscreen unavailable");
      }
    } catch {
      if (native) setNotice("브라우저의 전체 화면 종료 버튼을 이용해 주세요.");
      else {
        setCompact(true);
        setNotice("이 브라우저에서는 주소창을 숨길 수 없어 게임 영역만 넓혔어요.");
      }
    } finally {
      busy.current = false;
    }
  }

  const label = compact ? "넓은 화면 닫기" : native ? "전체 화면 종료" : "전체 화면";
  const overlay = connected && ((playing && (wide || active)) || (preparing && active));
  return (
    <main ref={surface} className={css.surface} data-overlay={overlay} data-wide={wide && playing}>
      <header className={css.header}>
        {header}
        <button type="button" className={css.toggle} onClick={toggle} aria-label={label} title={label} aria-pressed={active}>
          {active ? <Minimize size={18}/> : <Maximize size={18}/>}
          <span>{label}</span>
        </button>
      </header>
      {notice && <div role="status" className={css.notice}>{notice}</div>}
      {children}
    </main>
  );
}
