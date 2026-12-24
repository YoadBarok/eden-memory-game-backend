import { Global, Module } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { GameRepository } from './game.repository';
import { ScoreRepository } from './score.repository';

/** All database access goes through these repositories. */
@Global()
@Module({
  providers: [DatabaseService, GameRepository, ScoreRepository],
  exports: [GameRepository, ScoreRepository],
})
export class DatabaseModule {}
