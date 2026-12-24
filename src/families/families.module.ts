import { Module } from '@nestjs/common';
import { PhotosModule } from '../photos/photos.module';
import { FamiliesController } from './families.controller';

@Module({
  imports: [PhotosModule],
  controllers: [FamiliesController],
})
export class FamiliesModule {}
