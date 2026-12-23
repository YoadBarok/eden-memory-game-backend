import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GameSession } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { ScoreService } from '../score/score.service';
import { BoardSize, DELETE_GAMES_AFTER_MS, evaluateGame } from './game.rules';

@Injectable()
export class GameService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scoreService: ScoreService,
  ) {}

  async start(boardSize: BoardSize) {
    await this.deleteOldGames();
    // Timestamps come from the app clock (not the DB's) so start and finish
    // are measured the same way.
    const game = await this.prisma.gameSession.create({
      data: { boardSize, startedAt: new Date() },
    });
    return { id: game.id };
  }

  /**
   * Housekeeping on each new game instead of a scheduled job: drops game
   * records that can no longer be finished or saved.
   */
  private async deleteOldGames() {
    await this.prisma.gameSession.deleteMany({
      where: {
        startedAt: { lt: new Date(Date.now() - DELETE_GAMES_AFTER_MS) },
      },
    });
  }

  async finish(id: string, attempts: number) {
    const now = new Date();
    const game = await this.prisma.gameSession.findUnique({ where: { id } });
    if (!game) throw new NotFoundException('Game not found');
    if (game.finishedAt) return this.finishedResult(game, attempts);

    const result = evaluateGame(
      game.boardSize,
      attempts,
      now.getTime() - game.startedAt.getTime(),
    );
    if (result.ok === false) throw new BadRequestException(result.reason);

    // Conditional update so two simultaneous requests can't both finish it.
    const { count } = await this.prisma.gameSession.updateMany({
      where: { id, finishedAt: null },
      data: {
        finishedAt: now,
        attempts,
        seconds: result.seconds,
        score: result.score,
      },
    });
    if (count === 0) {
      // Finished by a parallel request in the meantime.
      const latest = await this.prisma.gameSession.findUnique({
        where: { id },
      });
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
  private finishedResult(game: GameSession, attempts: number) {
    if (game.attempts !== attempts) {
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
