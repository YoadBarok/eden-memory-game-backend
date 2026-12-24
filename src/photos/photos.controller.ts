import {
  BadRequestException,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { AdminTokenGuard } from '../common/admin-token.guard';
import { FamilyCodeGuard } from '../common/family-code.guard';
import { detectImageType } from './image-type';
import { PhotoStorage } from './photo.storage';

/** The app shrinks photos to ~100 KB before uploading; this is a safety cap. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_PHOTOS = 100;

@Controller('photos')
export class PhotosController {
  constructor(private readonly storage: PhotoStorage) {}

  /** Ids of all family photos, oldest first. */
  @Get()
  @UseGuards(FamilyCodeGuard)
  async list() {
    const photos = await this.storage.list();
    return photos.map(({ id }) => ({ id }));
  }

  @Get(':id')
  @UseGuards(FamilyCodeGuard)
  async read(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const photo = await this.storage.read(id);
    if (!photo) throw new NotFoundException('Photo not found');
    // A photo never changes (new photos get new ids), so phones may keep it,
    // but only privately: no shared caches.
    res.set({
      'Content-Type': photo.contentType,
      'Cache-Control': 'private, max-age=31536000, immutable',
    });
    return new StreamableFile(photo.stream);
  }

  @Post()
  @UseGuards(AdminTokenGuard)
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
    }),
  )
  async upload(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Send the photo as "photo"');
    const contentType = detectImageType(file.buffer);
    if (!contentType) {
      throw new BadRequestException('Only JPEG, PNG or WebP photos');
    }
    if ((await this.storage.list()).length >= MAX_PHOTOS) {
      throw new ConflictException(`There are already ${MAX_PHOTOS} photos`);
    }
    const id = randomUUID();
    await this.storage.save(id, file.buffer, contentType);
    return { id };
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(AdminTokenGuard)
  async remove(@Param('id', new ParseUUIDPipe()) id: string) {
    await this.storage.remove(id);
  }
}
