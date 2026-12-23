export const BOARD_SIZES = [4, 6] as const;
export type BoardSize = (typeof BOARD_SIZES)[number];

const MAX_SCORE = 100_000;
/** Even a perfect, very fast player needs at least this long per card. */
const MIN_SECONDS_PER_CARD = 0.25;
/** A started game that isn't finished within this time is rejected. */
export const GAME_TTL_MS = 2 * 60 * 60 * 1000;
/** A finished game must be saved to the leaderboard within this time. */
export const SAVE_WINDOW_MS = 30 * 60 * 1000;
export const MAX_ATTEMPTS = 10_000;
/**
 * Game records are deleted this long after they start. By then they can't
 * be finished (GAME_TTL_MS) or saved (SAVE_WINDOW_MS) anymore; saved scores
 * live in their own table and are kept.
 */
export const DELETE_GAMES_AFTER_MS = 24 * 60 * 60 * 1000;

export const pairsFor = (boardSize: number) => (boardSize * boardSize) / 2;

export const minSecondsFor = (boardSize: number) =>
  boardSize * boardSize * MIN_SECONDS_PER_CARD;

/** Same formula the frontend has always used. */
export const calculateScore = (seconds: number, attempts: number) =>
  Math.floor(MAX_SCORE / (Math.max(1, seconds) * Math.max(1, attempts)));

export type GameEvaluation =
  | { ok: true; seconds: number; score: number }
  | { ok: false; reason: string };

/**
 * Checks a finished game against what is physically possible and, if it
 * passes, scores it using the server-measured duration.
 */
export const evaluateGame = (
  boardSize: number,
  attempts: number,
  elapsedMs: number,
): GameEvaluation => {
  const pairs = pairsFor(boardSize);
  if (attempts < pairs) {
    return {
      ok: false,
      reason: `A ${boardSize}x${boardSize} game needs at least ${pairs} attempts`,
    };
  }
  if (elapsedMs > GAME_TTL_MS) {
    return { ok: false, reason: 'This game has expired' };
  }
  if (elapsedMs / 1000 < minSecondsFor(boardSize)) {
    return { ok: false, reason: 'That was impossibly fast' };
  }
  const seconds = Math.max(1, Math.round(elapsedMs / 1000));
  return { ok: true, seconds, score: calculateScore(seconds, attempts) };
};
