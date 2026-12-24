import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { DatabaseService } from './database/database.service';
import { GameRepository } from './database/game.repository';
import { FinishedGame, GameRecord, ScoreRecord } from './database/records';
import { ScoreRepository } from './database/score.repository';

/** In-memory stand-ins for the repositories (real-database tests: *.db-spec.ts). */
const createFakeDb = () => {
  const games = new Map<string, GameRecord>();
  const scores: ScoreRecord[] = [];
  let nextScoreId = 1;

  const gameRepository: Partial<GameRepository> = {
    create: async (boardSize, startedAt) => {
      const game: GameRecord = {
        id: randomUUID(),
        boardSize,
        startedAt,
        finishedAt: null,
        attempts: null,
        seconds: null,
        score: null,
        saved: false,
      };
      games.set(game.id, game);
      return { ...game };
    },
    findById: async (id) => {
      const game = games.get(id);
      return game ? { ...game } : null;
    },
    finish: async (id, result: FinishedGame) => {
      const game = games.get(id);
      if (!game || game.finishedAt) return false;
      Object.assign(game, result);
      return true;
    },
    deleteStartedBefore: async (cutoff) => {
      let count = 0;
      for (const [id, game] of games) {
        if (game.startedAt < cutoff) {
          games.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const scoreRepository: Partial<ScoreRepository> = {
    saveGameScore: async (gameId, data) => {
      const game = games.get(gameId);
      if (!game || game.saved) return null;
      game.saved = true;
      const now = new Date();
      const score = {
        id: nextScoreId++,
        ...data,
        createdAt: now,
        updatedAt: now,
      };
      scores.push(score);
      return score;
    },
    deleteById: async (id) => {
      const index = scores.findIndex((s) => s.id === id);
      if (index === -1) return false;
      scores.splice(index, 1);
      return true;
    },
    findAll: async () => scores,
    findTopTenPerBoard: async () => [],
    countHigher: async (boardSize, value) =>
      scores.filter((s) => s.boardSize === boardSize && s.value > value).length,
  };

  return { games, scores, gameRepository, scoreRepository };
};

describe('Game and score API', () => {
  let app: INestApplication;
  let db: ReturnType<typeof createFakeDb>;

  beforeEach(async () => {
    db = createFakeDb();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({})
      .overrideProvider(GameRepository)
      .useValue(db.gameRepository)
      .overrideProvider(ScoreRepository)
      .useValue(db.scoreRepository)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    delete process.env.ADMIN_TOKEN;
  });

  const http = () => request(app.getHttpServer());

  /** Starts a game that the server believes began `secondsAgo` ago. */
  const startGame = async (boardSize = 4, secondsAgo = 30) => {
    const { body } = await http()
      .post('/games')
      .send({ boardSize })
      .expect(201);
    db.games.get(body.id)!.startedAt = new Date(Date.now() - secondsAgo * 1000);
    return body.id as string;
  };

  it('plays, finishes and saves a game once', async () => {
    const id = await startGame(4, 30);

    const finish = await http()
      .post(`/games/${id}/finish`)
      .send({ attempts: 12 })
      .expect(201);
    expect(finish.body).toEqual({
      score: 277,
      seconds: 30,
      attempts: 12,
      rank: 1,
    });

    const saved = await http()
      .post('/score')
      .send({ gameId: id, name: '  Eden 🦄 ' })
      .expect(201);
    expect(saved.body).toMatchObject({
      name: 'Eden 🦄',
      value: 277,
      boardSize: 4,
    });

    await http()
      .post('/score')
      .send({ gameId: id, name: 'Eden again' })
      .expect(409);
    expect(db.scores).toHaveLength(1);
  });

  it('rejects the old "send any score" request', async () => {
    await http()
      .post('/score')
      .send({ name: 'Hacker', value: 99999, boardSize: 4 })
      .expect(400);
    expect(db.scores).toHaveLength(0);
  });

  it('validates the start request', async () => {
    await http().post('/games').send({ boardSize: 5 }).expect(400);
    await http().post('/games').send({ boardSize: '4' }).expect(400);
    await http()
      .post('/games')
      .send({ boardSize: 4, startedAt: '2020-01-01' })
      .expect(400);
  });

  it('rejects impossible results', async () => {
    const tooFast = await startGame(4, 1);
    const res = await http()
      .post(`/games/${tooFast}/finish`)
      .send({ attempts: 8 })
      .expect(400);
    expect(res.body.message).toBe('That was impossibly fast');

    const id = await startGame(4, 30);
    await http().post(`/games/${id}/finish`).send({ attempts: 7 }).expect(400);
    await http()
      .post(`/games/${id}/finish`)
      .send({ attempts: 1.5 })
      .expect(400);
  });

  it('returns the same result when finishing again, but refuses changes', async () => {
    const id = await startGame();
    const first = await http()
      .post(`/games/${id}/finish`)
      .send({ attempts: 9 })
      .expect(201);
    db.games.get(id)!.startedAt = new Date(Date.now() - 999_000);
    const again = await http()
      .post(`/games/${id}/finish`)
      .send({ attempts: 9 })
      .expect(201);
    expect(again.body).toEqual(first.body);
    await http().post(`/games/${id}/finish`).send({ attempts: 8 }).expect(409);
  });

  it('returns 404 for unknown games and 400 for malformed ids', async () => {
    await http()
      .post(`/games/${randomUUID()}/finish`)
      .send({ attempts: 9 })
      .expect(404);
    await http()
      .post('/games/not-a-uuid/finish')
      .send({ attempts: 9 })
      .expect(400);
  });

  it('only saves finished games, with friendly names', async () => {
    const id = await startGame();
    await http().post('/score').send({ gameId: id, name: 'Eden' }).expect(400);

    await http().post(`/games/${id}/finish`).send({ attempts: 9 }).expect(201);
    const rude = await http()
      .post('/score')
      .send({ gameId: id, name: 'sh1t' })
      .expect(400);
    expect(rude.body.message).toBe('Please choose a friendlier name 🙂');

    // A rejected name doesn't use up the save.
    await http().post('/score').send({ gameId: id, name: 'Eden' }).expect(201);
  });

  it('rejects saves after the save window', async () => {
    const id = await startGame();
    await http().post(`/games/${id}/finish`).send({ attempts: 9 }).expect(201);
    db.games.get(id)!.finishedAt = new Date(Date.now() - 31 * 60 * 1000);
    await http().post('/score').send({ gameId: id, name: 'Eden' }).expect(400);
  });

  it('deletes game records older than a day when a new game starts', async () => {
    const old = await startGame(4, 25 * 60 * 60);
    const recent = await startGame(4, 23 * 60 * 60);
    await startGame();
    expect(db.games.has(old)).toBe(false);
    expect(db.games.has(recent)).toBe(true);
    expect(db.games.size).toBe(2);
  });

  describe('DELETE /score/:id', () => {
    const saveScore = async () => {
      const id = await startGame();
      await http()
        .post(`/games/${id}/finish`)
        .send({ attempts: 9 })
        .expect(201);
      const { body } = await http()
        .post('/score')
        .send({ gameId: id, name: 'Eden' });
      return body.id as number;
    };

    it('is disabled when ADMIN_TOKEN is not set', async () => {
      const scoreId = await saveScore();
      await http().delete(`/score/${scoreId}`).expect(403);
    });

    it('needs the right token', async () => {
      process.env.ADMIN_TOKEN = 'secret-token';
      const scoreId = await saveScore();
      await http().delete(`/score/${scoreId}`).expect(401);
      await http()
        .delete(`/score/${scoreId}`)
        .set('x-admin-token', 'wrong-token!')
        .expect(401);
      await http()
        .delete(`/score/${scoreId}`)
        .set('x-admin-token', 'secret-token')
        .expect(204);
      expect(db.scores).toHaveLength(0);
      await http()
        .delete(`/score/${scoreId}`)
        .set('x-admin-token', 'secret-token')
        .expect(404);
    });
  });
});
