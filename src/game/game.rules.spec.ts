import { calculateScore, evaluateGame, GAME_TTL_MS } from './game.rules';

describe('evaluateGame', () => {
  it('scores a normal game with the server-measured time', () => {
    expect(evaluateGame(4, 12, 30_400)).toEqual({
      ok: true,
      seconds: 30,
      score: calculateScore(30, 12),
    });
  });

  it('rejects fewer attempts than pairs', () => {
    expect(evaluateGame(4, 7, 60_000)).toMatchObject({ ok: false });
    expect(evaluateGame(6, 17, 60_000)).toMatchObject({ ok: false });
    expect(evaluateGame(6, 18, 60_000)).toMatchObject({ ok: true });
  });

  it('rejects impossibly fast games', () => {
    expect(evaluateGame(4, 8, 3_000)).toEqual({
      ok: false,
      reason: 'That was impossibly fast',
    });
    expect(evaluateGame(4, 8, 4_000)).toMatchObject({ ok: true });
    expect(evaluateGame(6, 18, 8_000)).toMatchObject({ ok: false });
  });

  it('rejects expired games', () => {
    expect(evaluateGame(4, 10, GAME_TTL_MS + 1)).toEqual({
      ok: false,
      reason: 'This game has expired',
    });
  });
});

describe('calculateScore', () => {
  it('matches the frontend formula and never divides by zero', () => {
    expect(calculateScore(10, 10)).toBe(1000);
    expect(calculateScore(0, 0)).toBe(100_000);
  });
});
