import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { GameRepository } from '../database/game.repository';
import { RankedScore, ScoreRecord } from '../database/records';
import { ScoreRepository } from '../database/score.repository';
import { SAVE_WINDOW_MS } from '../game/game.rules';
import { CreateScoreDto } from './dto/create-score.dto';
import { cleanName } from './name-filter';

@Injectable()
export class ScoreService {
  constructor(
    private readonly scores: ScoreRepository,
    private readonly games: GameRepository,
  ) {}

  /** Saves the server-computed score of a finished game, once. */
  async create({ gameId, name }: CreateScoreDto): Promise<ScoreRecord> {
    const cleaned = cleanName(name);
    if (cleaned.ok === false) throw new BadRequestException(cleaned.reason);

    const game = await this.games.findById(gameId);
    if (!game?.finishedAt || game.score === null) {
      throw new BadRequestException('Finish the game before saving a score');
    }
    if (Date.now() - game.finishedAt.getTime() > SAVE_WINDOW_MS) {
      throw new BadRequestException('This game is too old to save');
    }
    const saved = await this.scores.saveGameScore(gameId, {
      name: cleaned.name,
      value: game.score,
      boardSize: game.boardSize,
    });
    if (!saved)
      throw new ConflictException('This score has already been saved');
    return saved;
  }

  async remove(id: number) {
    if (!(await this.scores.deleteById(id))) {
      throw new NotFoundException('Score not found');
    }
  }

  async findAll() {
    return this.scores.findAll();
  }

  async findTopTen() {
    const top = await this.scores.findTopTenPerBoard();
    const forBoard = (size: number): RankedScore[] =>
      top.filter((s) => s.boardSize === size);
    return { four: forBoard(4), six: forBoard(6) };
  }

  /** The place `value` would take on this board's leaderboard (ties share). */
  async getRank(boardSize: number, value: number) {
    return { rank: (await this.scores.countHigher(boardSize, value)) + 1 };
  }
}
