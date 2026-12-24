# The backend for Eden's memory game

The game can be played <a href="https://edens-memory-game.vercel.app/">here</a>, repo is <a href="https://github.com/YoadBarok/edens-memory-game">here</a>

For local development clone the repo, create a postgresql DB and provide its complete URL in a .env file, and run docker-compose up

## API

| Endpoint                   | What it does                                                                                            |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `GET /images`              | Emoji used for the cards                                                                                |
| `POST /games`              | `{ boardSize: 4 \| 6 }` → `{ id }`. Starts a game; the server records the start time                    |
| `POST /games/:id/finish`   | `{ attempts }` → `{ score, seconds, attempts, rank }`. Scores the game with the server-measured time    |
| `POST /score`              | `{ gameId, name }`. Saves a finished game to the leaderboard, once                                      |
| `GET /score/top-ten`       | Top 10 per board size                                                                                   |
| `DELETE /score/:id`        | Removes a leaderboard entry. Needs the `x-admin-token` header (see below)                               |
| `GET /photos`              | The family's name and photo ids. Needs `x-family-code` (or `x-family-admin-code`)                       |
| `GET /photos/:id`          | One of the family's photos. Same codes                                                                  |
| `POST /photos`             | Uploads a photo (multipart `photo`, JPEG/PNG/WebP, max 2 MB, max 100 per family). `x-family-admin-code` |
| `DELETE /photos/:id`       | Removes one of the family's photos. `x-family-admin-code`                                               |
| `GET /families`            | Owner: all families with photo counts. Needs `x-admin-token`                                            |
| `POST /families`           | Owner: `{ name }` → the new family with its two codes (shown once). `x-admin-token`                     |
| `POST /families/:id/codes` | Owner: new codes for a family; the old ones stop working. `x-admin-token`                               |

## Leaderboard protection

- **Scores are computed on the server.** The client can't send a score, only a game id. The server measures the game's duration itself, rejects impossible results (fewer attempts than pairs, faster than 0.25 s per card, older than 2 hours) and accepts one save per game, within 30 minutes.
- **Names are filtered** (`src/score/name-filter.ts`) for English profanity with the `obscenity` library, including tricks like `sh1t`, `fuuuck` or `f.u.c.k`.
- **Removing an entry** that slips through:

  ```sh
  curl -X DELETE https://eden-memory-game-backend.vercel.app/score/<id> \
    -H "x-admin-token: $ADMIN_TOKEN"
  ```

  The ids are in `GET /score/top-ten`. Set `ADMIN_TOKEN` in the Vercel project; without it, deleting is disabled.

## Families and their photos

Each family has its own private photos, in its own folder of the private Vercel Blob store (`eden-family-photos`, connected to this project, which sets `BLOB_READ_WRITE_TOKEN`). Photos have no public URL; the API serves them only with that family's code.

- **Families are created by the owner** on the game's owner page (`/#/families`), with `ADMIN_TOKEN`. There is no public sign-up.
- **Each family gets two codes:** a viewing code, entered once per phone, and a photo-manager code for uploading and deleting (`/#/photos`). Only SHA-256 hashes of the codes are stored, so they're shown once; the owner can issue new ones.
- The leaderboard is shared by everyone.

## Database (Prisma 8)

The schema is `prisma/schema.prisma`. All queries live in `src/database/` (`GameRepository`, `ScoreRepository`); the rest of the app never talks to the database directly.

**Changing the schema:**

```sh
npx prisma contract emit                 # regenerates src/prisma/contract.* (commit them)
npx prisma migration plan --name <what>  # writes a migration into migrations/app/ (commit it)
```

**Applying migrations to production** is never automatic. After pulling a new one, run it with the production `DATABASE_URL`:

```sh
npx prisma db migrate --db "<production DATABASE_URL>"
```

## Tests

```sh
npm test         # unit and HTTP tests (in-memory, no database needed)
npm run test:db  # repository tests against a real, empty Postgres:
                 #   npx prisma db migrate --db "$TEST_DATABASE_URL" first (tables are wiped)
```

CI runs both, with a throwaway Postgres.
