import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { GameModule } from './game/game.module';
import { ImagesModule } from './images/images.module';
import { PrismaModule } from './prisma.module';
import { ScoreModule } from './score/score.module';

@Module({
  imports: [PrismaModule, ScoreModule, GameModule, ImagesModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
