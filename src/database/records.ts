/** Rows as the app uses them; mirrors prisma/schema.prisma. */
export type GameRecord = {
  id: string;
  boardSize: number;
  startedAt: Date;
  finishedAt: Date | null;
  attempts: number | null;
  seconds: number | null;
  score: number | null;
  saved: boolean;
};

export type ScoreRecord = {
  id: number;
  value: number;
  name: string;
  boardSize: number;
  createdAt: Date;
  updatedAt: Date;
};

export type RankedScore = Pick<
  ScoreRecord,
  'id' | 'value' | 'name' | 'boardSize'
> & { rank: number };

export type FinishedGame = {
  finishedAt: Date;
  attempts: number;
  seconds: number;
  score: number;
};

/** A family as the app uses it; the code hashes stay in the database layer. */
export type FamilyRecord = { id: string; name: string; createdAt: Date };
