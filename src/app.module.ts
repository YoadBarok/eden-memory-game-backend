import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { GameModule } from './game/game.module';
import { ImagesModule } from './images/images.module';
import { DatabaseModule } from './database/database.module';
import { ScoreModule } from './score/score.module';

@Module({
  imports: [DatabaseModule, ScoreModule, GameModule, ImagesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
