import { Module } from '@nestjs/common';
import { PhotoStorage } from './photo.storage';
import { PhotosController } from './photos.controller';

@Module({
  controllers: [PhotosController],
  providers: [PhotoStorage],
})
export class PhotosModule {}
