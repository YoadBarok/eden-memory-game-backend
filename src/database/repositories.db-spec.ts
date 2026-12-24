/**
 * Runs the repositories against a real Postgres: `npm run test:db` with
 * TEST_DATABASE_URL pointing at an empty, migrated test database
 * (`npx prisma db migrate --db "$TEST_DATABASE_URL"`). Tables are wiped.
 */
import {
  createDatabase,
  Database,
  DatabaseService,
  sslFor,
} from './database.service';
import { FamilyRepository } from './family.repository';
import { GameRepository } from './game.repository';
import { ScoreRepository } from './score.repository';

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error('Set TEST_DATABASE_URL to run the database tests');

describe('repositories (real database)', () => {
  let db: Database;
  let close: () => Promise<void>;
  let games: GameRepository;
  let scores: ScoreRepository;
  let families: FamilyRepository;

  beforeAll(async () => {
    ({ db, close } = await createDatabase(url));
    const service = { db } as DatabaseService;
    games = new GameRepository(service);
    scores = new ScoreRepository(service);
    families = new FamilyRepository(service);
  });

  afterAll(() => close());

  beforeEach(async () => {
    await db.execute(
      db.raw.sql`TRUNCATE "Score", "GameSession", "Family" RESTART IDENTITY`
        .affectedCount()
        .build(),
    );
  });

  const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

  const addScores = async (boardSize: number, values: number[]) => {
    for (const value of values) {
      const game = await games.create(boardSize, minutesAgo(1));
      await scores.saveGameScore(game.id, {
        name: `p${value}`,
        value,
        boardSize,
      });
    }
  };

  it('uses SSL for remote databases only', () => {
    expect(sslFor('postgresql://u:p@ep-x.eu-central-1.aws.neon.tech/db')).toBe(
      true,
    );
    expect(sslFor('postgresql://u:p@localhost:5432/test')).toBe(false);
    expect(
      sslFor('postgresql://u:p@db.example.com/db?sslmode=disable'),
    ).toBeUndefined();
  });

  it('creates and finds games', async () => {
    const startedAt = minutesAgo(1);
    const game = await games.create(4, startedAt);
    expect(game).toMatchObject({
      boardSize: 4,
      finishedAt: null,
      saved: false,
    });
    expect(game.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(await games.findById(game.id)).toEqual(game);
    expect(
      await games.findById('00000000-0000-0000-0000-000000000000'),
    ).toBeNull();
  });

  it('finishes a game only once', async () => {
    const { id } = await games.create(4, minutesAgo(1));
    const result = {
      finishedAt: new Date(),
      attempts: 12,
      seconds: 30,
      score: 277,
    };
    const [a, b] = await Promise.all([
      games.finish(id, result),
      games.finish(id, { ...result, attempts: 99 }),
    ]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(await games.findById(id)).toMatchObject({ seconds: 30, score: 277 });
  });

  it('deletes games started before a cutoff', async () => {
    const old = await games.create(4, minutesAgo(25 * 60));
    const recent = await games.create(4, minutesAgo(23 * 60));
    expect(await games.deleteStartedBefore(minutesAgo(24 * 60))).toBe(1);
    expect(await games.findById(old.id)).toBeNull();
    expect(await games.findById(recent.id)).not.toBeNull();
  });

  it('saves a game score once, even with parallel requests', async () => {
    const { id } = await games.create(6, minutesAgo(1));
    const score = { name: 'Eden', value: 555, boardSize: 6 };
    const results = await Promise.all([
      scores.saveGameScore(id, score),
      scores.saveGameScore(id, score),
      scores.saveGameScore(id, score),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await scores.findAll()).toEqual([
      expect.objectContaining({ id: 1, ...score }),
    ]);
    expect((await games.findById(id))?.saved).toBe(true);
  });

  it('deletes a score by id', async () => {
    await addScores(4, [100]);
    expect(await scores.deleteById(1)).toBe(true);
    expect(await scores.deleteById(1)).toBe(false);
    expect(await scores.findAll()).toEqual([]);
  });

  it('lists the top ten places per board, ties sharing a place', async () => {
    await addScores(4, [50, 900, 300, 300, 10, 20, 30, 40, 60, 70, 80, 5]);
    await addScores(6, [1000]);
    const top = await scores.findTopTenPerBoard();
    const four = top.filter((s) => s.boardSize === 4);
    expect(four.map((s) => [s.value, s.rank])).toEqual([
      [900, 1],
      [300, 2],
      [300, 2],
      [80, 4],
      [70, 5],
      [60, 6],
      [50, 7],
      [40, 8],
      [30, 9],
      [20, 10],
    ]);
    expect(four[0]).toEqual({
      id: 2,
      value: 900,
      name: 'p900',
      boardSize: 4,
      rank: 1,
    });
    expect(top.filter((s) => s.boardSize === 6)).toEqual([
      expect.objectContaining({ value: 1000, rank: 1 }),
    ]);
  });

  it('counts higher scores on the same board', async () => {
    await addScores(4, [900, 300, 300, 100]);
    await addScores(6, [5000]);
    expect(await scores.countHigher(4, 300)).toBe(1);
    expect(await scores.countHigher(4, 301)).toBe(1);
    expect(await scores.countHigher(4, 50)).toBe(4);
    expect(await scores.countHigher(4, 10_000)).toBe(0);
  });

  it('creates families and finds them by code hash', async () => {
    const hashes = (n: string) => ({
      viewCodeHash: n.repeat(64),
      adminCodeHash: n.toUpperCase().repeat(64),
    });
    const baroks = await families.create('Baroks', hashes('a'));
    const cousins = await families.create('Cousins', hashes('b'));
    expect(baroks).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Baroks',
      createdAt: expect.any(Date),
    });
    expect((await families.findAll()).map((f) => f.name)).toEqual([
      'Baroks',
      'Cousins',
    ]);
    expect(await families.findByViewCode('b'.repeat(64))).toEqual(cousins);
    expect(await families.findByAdminCode('A'.repeat(64))).toEqual(baroks);
    expect(await families.findByViewCode('c'.repeat(64))).toBeNull();
    expect(await families.findById(baroks.id)).toEqual(baroks);

    expect(await families.replaceCodes(baroks.id, hashes('c'))).toBe(true);
    expect(await families.findByViewCode('a'.repeat(64))).toBeNull();
    expect(await families.findByViewCode('c'.repeat(64))).toEqual(baroks);
    expect(
      await families.replaceCodes(
        '00000000-0000-4000-8000-000000000000',
        hashes('d'),
      ),
    ).toBe(false);
    // Codes are unique.
    await expect(families.create('Copy', hashes('b'))).rejects.toThrow();
  });
});
