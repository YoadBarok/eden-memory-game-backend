import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GameRepository } from '../database/game.repository';
import { GameRecord } from '../database/records';
import { ScoreService } from '../score/score.service';
import { BoardSize, DELETE_GAMES_AFTER_MS, evaluateGame } from './game.rules';

@Injectable()
export class GameService {
  constructor(
    private readonly games: GameRepository,
    private readonly scoreService: ScoreService,
  ) {}

  async start(boardSize: BoardSize) {
    // Housekeeping on each new game instead of a scheduled job: drops game
    // records that can no longer be finished or saved.
    await this.games.deleteStartedBefore(
      new Date(Date.now() - DELETE_GAMES_AFTER_MS),
    );
    // Timestamps come from the app clock (not the DB's) so start and finish
    // are measured the same way.
    const game = await this.games.create(boardSize, new Date());
    return { id: game.id };
  }

  async finish(id: string, attempts: number) {
    const now = new Date();
    const game = await this.games.findById(id);
    if (!game) throw new NotFoundException('Game not found');
    if (game.finishedAt) return this.finishedResult(game, attempts);

    const result = evaluateGame(
      game.boardSize,
      attempts,
      now.getTime() - game.startedAt.getTime(),
    );
    if (result.ok === false) throw new BadRequestException(result.reason);

    // Conditional update so two simultaneous requests can't both finish it.
    const finished = await this.games.finish(id, {
      finishedAt: now,
      attempts,
      seconds: result.seconds,
      score: result.score,
    });
    if (!finished) {
      // Finished by a parallel request in the meantime.
      const latest = await this.games.findById(id);
      if (!latest) throw new NotFoundException('Game not found');
      return this.finishedResult(latest, attempts);
    }

    return this.withRank(
      game.boardSize,
      result.score,
      result.seconds,
      attempts,
    );
  }

  /**
   * Finishing is idempotent: repeating it (a retry, or React running an
   * effect twice) returns the stored result. Different attempts are refused.
   */
  private finishedResult(game: GameRecord, attempts: number) {
    if (
      game.attempts !== attempts ||
      game.score === null ||
      game.seconds === null
    ) {
      throw new ConflictException('This game is already finished');
    }
    return this.withRank(game.boardSize, game.score, game.seconds, attempts);
  }

  private async withRank(
    boardSize: number,
    score: number,
    seconds: number,
    attempts: number,
  ) {
    const { rank } = await this.scoreService.getRank(boardSize, score);
    return { score, seconds, attempts, rank };
  }
}
