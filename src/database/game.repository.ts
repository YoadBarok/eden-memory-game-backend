import { Injectable } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { FinishedGame, GameRecord } from './records';

@Injectable()
export class GameRepository {
  constructor(private readonly database: DatabaseService) {}

  private get games() {
    return this.database.db.orm.public.GameSession;
  }

  async create(boardSize: number, startedAt: Date): Promise<GameRecord> {
    return this.games.create({ boardSize, startedAt });
  }

  async findById(id: string): Promise<GameRecord | null> {
    return this.games.whereUnique({ id }).first();
  }

  /** Records the result unless the game is already finished. */
  async finish(id: string, result: FinishedGame): Promise<boolean> {
    const count = await this.games
      .where({ id, finishedAt: null })
      .updateAndCount(result);
    return count > 0;
  }

  async deleteStartedBefore(cutoff: Date): Promise<number> {
    return this.games.where((g) => g.startedAt.lt(cutoff)).deleteAndCount();
  }
}
