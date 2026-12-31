import { ArrowRight, ArrowUpRight, Check, CircleAlert, Gamepad2, Mail, MonitorPlay, Smartphone, Trophy, UsersRound } from "lucide-react";
import { HomeGames, HomeHero } from "@/components/HomeGames";
import catalog from "@/content/games.json";
import home from "@/content/home.json";
import programs from "@/content/programs.json";
import { isArena } from "@/game/engine";
import { MAX_SOLO_PLAYERS, MAX_TEAMS } from "@/game/protocol";
import css from "./Home.module.css";

const { site, games } = catalog;
const teamCount = games.filter(game => !isArena(game.kind)).length;
const stepIcons = [MonitorPlay, Smartphone, Gamepad2, Trophy];

export default function IntroPage() {
  return (
    <main className={css.home} id="top">
      <header className={css.header}>
        <div className={css.wrap}>
          <a href="#top" className={css.brand} aria-label={site.name + " 홈"}><Gamepad2 aria-hidden />{site.name}</a>
          <nav aria-label="페이지 안내">
            <a href="#games">게임 소개</a><a href="#events">행사별 추천</a>
            <a href="#how-to-play">이용 방법</a><a href="#pricing">요금 안내</a>
            <a href={`mailto:${site.contactEmail}`}>문의</a>
          </nav>
          <a className={css.admin} href="/backstage/">운영자 입장 <ArrowUpRight size={17} aria-hidden /></a>
        </div>
      </header>

      <section className={css.hero} aria-labelledby="hero-title">
        <HomeHero />
        <div className={css.wrap}>
          <div className={css.pitch}>
            <p className={css.eyebrow}><i/> 앱 설치 없는 실시간 파티 게임</p>
            <h1 id="hero-title">{home.headline[0]}<br/><em>{home.headline[1]}</em></h1>
            <p className={css.intro}>{home.intro}</p>
            <div className={css.actions}>
              <a className={css.primary} href="/backstage/">{home.create}<ArrowRight size={19} aria-hidden/></a>
              <a className={css.secondary} href="#pricing">1일권 1,000원</a>
            </div>
            <p className={css.facts}>개인전 최대 {MAX_SOLO_PLAYERS}명 <span>·</span> 조 대항전 최대 {MAX_TEAMS}개 조</p>
          </div>
        </div>
      </section>

      <div className={css.wrap}>
        <HomeGames />
        <section className={css.section} id="events" aria-labelledby="event-title">
          <h2 id="event-title">우리 행사에는 어떤 게임이 좋을까요?</h2>
          <div className={css.modes}>
            <article>
              <Trophy aria-hidden/><h3>개인전 <span>최대 {MAX_SOLO_PLAYERS}명</span></h3>
              <strong>게임 {games.length}종</strong><p>{home.solo}</p>
            </article>
            <article>
              <UsersRound aria-hidden/><h3>조 대항전 <span>최대 {MAX_TEAMS}개 조</span></h3>
              <strong>게임 {teamCount}종</strong><p>{home.team}</p>
            </article>
          </div>
          <p className={css.note}>{home.selectMode}</p>
          <div className={css.events}>
            <div>
              <h3>행사별 추천 순서</h3>
              <p>{home.eventNote}</p>
            </div>
            <div>{home.events.map(({ id, title, intro }, index) => {
              const program = programs.find(p => p.id === id);
              if (!program) return null;
              return (
                <details key={id} name="event" open={index === 0}>
                  <summary>{title}<span>{program.name}</span></summary>
                  <p>{intro}</p>
                  <ol>{program.games.map(gameId => <li key={gameId}>{games.find(g => g.id === gameId)?.name}</li>)}</ol>
                </details>
              );
            })}</div>
          </div>
        </section>

        <section className={css.section} id="how-to-play" aria-labelledby="steps-title">
          <h2 id="steps-title">처음이라면 이렇게 시작하세요</h2>
          <p className={css.note}>진행자는 방 설정에서 입장 코드를 저장하고 행사장 화면을 열어 주세요. 참가자는 초대 링크나 QR로 입장해요.</p>
          <ol className={css.steps}>{site.steps.map((step, i) => {
            const Icon = stepIcons[i % stepIcons.length];
            return <li key={step.title}><Icon aria-hidden/><small>0{i+1}</small><h3>{step.title}</h3><p>{step.description}</p></li>;
          })}</ol>
          <details className={css.features}>
            <summary>게임 페이지 안내</summary>
            {site.features.map(feature => <p key={feature.title}><b>{feature.title}</b> {feature.description}</p>)}
          </details>
        </section>

        <section className={css.section} id="pricing" aria-labelledby="price-title">
          <h2 id="price-title">이용 시간과 요금</h2>
          <div className={css.prices}>
            {[home.trial, home.pass].map((items,i) =>
              <article key={i}>
                <h3>{i ? "1일권" : "10분 체험"}</h3>
                <strong>{i ? "1,000원" : "무료"}</strong>
                <ul>{items.map(item => <li key={item}><Check aria-hidden size={17}/>{item}</li>)}</ul>
                <a href={i ? "/backstage/#day-pass" : "/backstage/"} className={i ? css.secondary : css.primary}>
                  {i ? "1일권 안내 및 코드 입력" : home.create}<ArrowRight aria-hidden size={18}/>
                </a>
              </article>
            )}
          </div>
          <p className={css.caution}><CircleAlert size={18} aria-hidden/>{home.expiry}</p>
        </section>

        <footer className={css.footer}>
          <div><h2>문의 사항이 있으신가요?</h2><p>{home.support}</p></div>
          <a href={`mailto:${site.contactEmail}`}><Mail size={18} aria-hidden/>{site.contactEmail}</a>
          {site.coffeeProfile && <a href="/api/coffee" target="_blank" rel="noopener noreferrer">{site.coffeeLabel}</a>}
          <small>© {new Date().getFullYear()} {site.name}</small>
        </footer>
      </div>
    </main>
  );
}
