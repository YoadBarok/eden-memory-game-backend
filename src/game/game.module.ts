import { Module } from '@nestjs/common';
import { ScoreModule } from '../score/score.module';
import { GameController } from './game.controller';
import { GameService } from './game.service';

@Module({
  imports: [ScoreModule],
  controllers: [GameController],
  providers: [GameService],
})
export class GameModule {}
