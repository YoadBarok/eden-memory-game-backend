import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { GameModule } from './game/game.module';
import { ImagesModule } from './images/images.module';
import { FamiliesModule } from './families/families.module';
import { PhotosModule } from './photos/photos.module';
import { DatabaseModule } from './database/database.module';
import { ScoreModule } from './score/score.module';

@Module({
  imports: [
    DatabaseModule,
    ScoreModule,
    GameModule,
    ImagesModule,
    PhotosModule,
    FamiliesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
