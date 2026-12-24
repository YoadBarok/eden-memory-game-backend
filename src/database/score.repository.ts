import { Injectable } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { RankedScore, ScoreRecord } from './records';

type NewScore = Pick<ScoreRecord, 'name' | 'value' | 'boardSize'>;

@Injectable()
export class ScoreRepository {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.db;
  }

  /**
   * Marks the game as saved and stores its score, atomically. Returns null
   * if the game was already saved (e.g. by a parallel request).
   */
  async saveGameScore(
    gameId: string,
    score: NewScore,
  ): Promise<ScoreRecord | null> {
    return this.db.transaction(async (tx) => {
      const claimed = await tx.orm.public.GameSession.where({
        id: gameId,
        saved: false,
      }).updateAndCount({ saved: true });
      if (claimed === 0) return null;
      return tx.orm.public.Score.create({ ...score, updatedAt: new Date() });
    });
  }

  /** Returns false if there was no such score. */
  async deleteById(id: number): Promise<boolean> {
    const deleted = await this.db.orm.public.Score.whereUnique({
      id,
    }).deleteFirst();
    return deleted !== null;
  }

  async findAll(): Promise<ScoreRecord[]> {
    return this.db.orm.public.Score.all();
  }

  /** The 10 best places on each board (ties share a place). */
  async findTopTenPerBoard(): Promise<RankedScore[]> {
    const plan = this.db.raw.sql`
      SELECT id, value, name, "boardSize", "rank"
      FROM (
        SELECT id, value, name, "boardSize",
          CAST(RANK() OVER (PARTITION BY "boardSize" ORDER BY value DESC) AS INTEGER) AS "rank"
        FROM "Score"
      ) ranked
      WHERE "rank" <= 10
      ORDER BY "boardSize", "rank"
    `
      .returnsRow({
        id: 'pg/int4@1',
        value: 'pg/int4@1',
        name: 'pg/text@1',
        boardSize: 'pg/int4@1',
        rank: 'pg/int4@1',
      })
      .build();
    return this.db.query(plan);
  }

  /** How many scores on this board are higher than `value`. */
  async countHigher(boardSize: number, value: number): Promise<number> {
    const { n } = await this.db.orm.public.Score.where((s) =>
      s.boardSize.eq(boardSize),
    )
      .where((s) => s.value.gt(value))
      .aggregate((a) => ({ n: a.count() }));
    return Number(n);
  }
}
