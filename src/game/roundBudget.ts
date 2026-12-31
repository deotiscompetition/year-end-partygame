type TimedGame = { durationSec: number };

// 서버 alarm()은 같은 시각에 라운드 종료보다 방 만료를 먼저 처리한다.
// 표시용 초 단위 반올림은 판정이 끝난 뒤에만 적용한다.
export function roundBudget(remainingMs: number, countdownMs: number, games: readonly TimedGame[]) {
  const requiredMs = games.reduce((sum, game) => sum + countdownMs + game.durationSec * 1000, 0);
  const spareMs = remainingMs - requiredMs;
  return {
    requiredMs,
    canStart: games.length > 0 && remainingMs > countdownMs,
    fits: games.length === 0 || spareMs > 0,
    // 결과를 볼 시간이 짧다는 안내용 기준이며 시작을 제한하지 않는다.
    tight: games.length > 0 && spareMs > 0 && spareMs <= 10000,
  };
}
