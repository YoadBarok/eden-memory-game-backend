-- CreateTable
CREATE TABLE "GameSession" (
    "id" UUID NOT NULL,
    "boardSize" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    "attempts" INTEGER,
    "seconds" INTEGER,
    "score" INTEGER,
    "saved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "GameSession_pkey" PRIMARY KEY ("id")
);

