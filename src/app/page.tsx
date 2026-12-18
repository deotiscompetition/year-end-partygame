import { ArrowRight, Gamepad2, MonitorPlay, Smartphone, UsersRound } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import catalog from "@/content/games.json";

const CYAN = "#00e5ff";
const PINK = "#ff2fd0";
const YELLOW = "#ffd400";
const glow = (color: string) => ({ "--glow": color }) as CSSProperties;
const featureIcons = [UsersRound, Gamepad2, MonitorPlay, Smartphone];

export default function IntroPage() {
  const { site, games } = catalog;
  const gameCount = games.length;

  return (
    <main className="neon-board min-h-dvh px-4 py-5 sm:px-7 sm:py-8">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 md:gap-14">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 font-black text-gold" aria-label={`${site.name} 홈`}>
            <Gamepad2 aria-hidden className="neon-icon size-9" style={glow(YELLOW)} />
            <span className="text-xl sm:text-2xl">{site.name}</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-bold text-mist" aria-label="페이지 안내">
            <a href="#games" className="hover:text-snow">게임 소개</a>
            <a href="#how-to-play" className="hover:text-snow">이용 방법</a>
            <a href={`mailto:${site.contactEmail}`} className="hover:text-snow">문의</a>
            <a href="/backstage/" className="rounded-lg border border-gold px-4 py-2 text-gold">운영자 입장</a>
          </nav>
        </header>

        <section className="grid items-center gap-8 lg:grid-cols-[1.3fr_0.7fr]" aria-labelledby="hero-title">
          <div className="flex flex-col items-start gap-5">
            <p className="rounded-full border border-cyan-300/40 px-4 py-1 text-sm font-bold text-cyan-200">행사 진행용 실시간 파티 게임</p>
            <h1 id="hero-title" className="max-w-4xl text-4xl font-black leading-tight break-keep sm:text-6xl">
              {site.tagline}
            </h1>
            <p className="max-w-3xl text-base leading-8 text-mist sm:text-lg">{site.description}</p>
            <div className="flex flex-wrap gap-3">
              <a href="/backstage/" className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-3 font-black text-night">
                10분 무료로 방 만들기 <ArrowRight aria-hidden className="size-5" />
              </a>
              <a href="/backstage/#day-pass" className="rounded-xl border border-cyan-300 px-5 py-3 font-bold text-cyan-200">1일권 1,000원 · 승인 후 24시간</a>
              {site.coffeeProfile && (
                <a href="/api/coffee" target="_blank" rel="noopener noreferrer" className="rounded-xl border border-gold px-5 py-3 font-bold text-gold">
                  ☕ {site.coffeeLabel}
                </a>
              )}
              <a href="#how-to-play" className="rounded-xl border border-line px-5 py-3 font-bold">이용 방법 보기</a>
            </div>
          </div>

          <aside className="neon-frame flex flex-col items-center gap-3 p-7 text-center" style={glow(PINK)}>
            <div role="img" aria-label="동물 옷을 입고 달리는 3D 술래잡기 캐릭터" className="aspect-[2.3] w-full rounded-2xl bg-[url(/tag-party.png)] bg-cover bg-center" />
            <p className="text-sm font-bold text-cyan-200">개인전 전용 · 3D 술래잡기</p>
            <strong className="neon-text text-7xl font-black sm:text-8xl" style={glow(CYAN)}>{gameCount}</strong>
            <h2 className="neon-text text-2xl font-black" style={glow(PINK)}>가지 미니게임</h2>
            <p className="max-w-xs text-sm leading-6 text-mist">3D 술래잡기·두뇌·리듬 게임을 함께 즐기고, 큰 화면에서 실시간 점수를 확인해요.</p>
          </aside>
        </section>

        <section id="games" aria-labelledby="features-title" className="scroll-mt-6">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="mb-1 text-sm font-bold text-cyan-200">누구나 쉽게 참여해요</p>
              <h2 id="features-title" className="text-2xl font-black sm:text-3xl">게임 페이지 안내</h2>
            </div>
            <span className="text-sm text-mist">앱 설치 없이 모바일 브라우저에서 바로 참여</span>
          </div>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {site.features.map((feature, index) => {
              const Icon = featureIcons[index % featureIcons.length];
              return (
                <li key={feature.title} className="rounded-2xl border border-line bg-panel/80 p-5">
                  <Icon aria-hidden className="mb-4 size-7 text-gold" />
                  <h3 className="mb-2 font-black">{feature.title}</h3>
                  <p className="text-sm leading-6 text-mist">{feature.description}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section id="how-to-play" aria-labelledby="steps-title" className="scroll-mt-6 grid gap-6 lg:grid-cols-[0.7fr_1.3fr]">
          <div>
            <p className="mb-1 text-sm font-bold text-pink-200">처음 이용하시나요?</p>
            <h2 id="steps-title" className="text-2xl font-black sm:text-3xl">이용 방법</h2>
            <p className="mt-3 max-w-md leading-7 text-mist">운영자는 방을 준비하고, 참가자는 QR 코드로 접속해 함께 게임을 즐깁니다.</p>
          </div>
          <ol className="grid gap-3 sm:grid-cols-2">
            {site.steps.map((step, index) => (
              <li key={step.title} className="flex gap-4 rounded-2xl border border-line bg-panel/80 p-5">
                <span className="neon-text text-3xl font-black" style={glow(index % 2 ? PINK : CYAN)}>{String(index + 1).padStart(2, "0")}</span>
                <div><h3 className="mb-1 font-black">{step.title}</h3><p className="text-sm leading-6 text-mist">{step.description}</p></div>
              </li>
            ))}
          </ol>
        </section>

        <footer className="neon-frame flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7" style={glow(CYAN)}>
          <div>
            <h2 className="mb-1 text-lg font-black">문의 사항이 있으신가요?</h2>
            <p className="text-sm text-mist">이용 중 궁금한 점이나 제안이 있으면 이메일로 연락해 주세요.</p>
          </div>
          <a href={`mailto:${site.contactEmail}`} className="break-all font-bold text-cyan-200 underline underline-offset-4">{site.contactEmail}</a>
        </footer>
        <p className="pb-2 text-center text-xs text-mist">© {new Date().getFullYear()} {site.name}</p>
      </div>
    </main>
  );
}
