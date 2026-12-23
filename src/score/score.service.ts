import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Score } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { SAVE_WINDOW_MS } from '../game/game.rules';
import { CreateScoreDto } from './dto/create-score.dto';
import { cleanName } from './name-filter';

@Injectable()
export class ScoreService {
  constructor(private prisma: PrismaService) {}

  /** Saves the server-computed score of a finished game, once. */
  async create({ gameId, name }: CreateScoreDto): Promise<Score> {
    const cleaned = cleanName(name);
    if (cleaned.ok === false) throw new BadRequestException(cleaned.reason);

    return this.prisma.$transaction(async (tx) => {
      const game = await tx.gameSession.findUnique({ where: { id: gameId } });
      if (!game?.finishedAt || game.score === null) {
        throw new BadRequestException('Finish the game before saving a score');
      }
      if (Date.now() - game.finishedAt.getTime() > SAVE_WINDOW_MS) {
        throw new BadRequestException('This game is too old to save');
      }
      const { count } = await tx.gameSession.updateMany({
        where: { id: gameId, saved: false },
        data: { saved: true },
      });
      if (count === 0) {
        throw new ConflictException('This score has already been saved');
      }
      return tx.score.create({
        data: {
          name: cleaned.name,
          value: game.score,
          boardSize: game.boardSize,
        },
      });
    });
  }

  async remove(id: number) {
    try {
      await this.prisma.score.delete({ where: { id } });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('Score not found');
      }
      throw error;
    }
  }

  async findAll() {
    return this.prisma.score.findMany();
  }

  async findTopTen() {
    const query = this.prisma.$queryRaw`
     SELECT
      id,
      value,
      name,
      "boardSize",
      "rank"
    FROM
      (
        SELECT
          id,
          value,
          name,
          "boardSize",
          CAST(
            RANK() OVER (
              PARTITION BY "boardSize"
            ORDER BY
              value DESC
            ) AS INTEGER
          ) AS "rank"
        FROM
          "Score"
      )rankQuery
    WHERE
      "rank" <= 10
    ORDER BY
      "boardSize",
      "rank";
    `;

    const results = (await query) as Score[];

    return results.reduce(
      (acc, curr) => {
        if (curr.boardSize === 4) {
          acc.four.push(curr);
        }
        if (curr.boardSize === 6) {
          acc.six.push(curr);
        }
        return acc;
      },
      { four: [], six: [] },
    );
  }

  async getRank(boardSize: number, value: number) {
    const rankQuery = await this.prisma.$queryRaw<
      { value: number; rank: number }[]
    >`
      SELECT id, value, CAST(RANK() OVER (ORDER BY value DESC) AS INTEGER) as rank
      FROM "Score"
      WHERE "boardSize" = ${boardSize} AND value >= ${value}
      ORDER BY value DESC
    `;

    const rank = rankQuery.find((r) => r.rank && r.value === value);

    return { rank: rank?.rank || rankQuery.length + 1 };
  }
}
