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
import { FamilyRecord } from '../database/records';
import {
  CurrentFamily,
  FamilyAdminGuard,
  FamilyViewerGuard,
} from '../families/family.guards';
import { detectImageType } from './image-type';
import { PhotoStorage } from './photo.storage';

/** The app shrinks photos to ~100 KB before uploading; this is a safety cap. */
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
/** Per family. */
export const MAX_PHOTOS = 100;

/** A family's own photos; which family comes from the code sent. */
@Controller('photos')
export class PhotosController {
  constructor(private readonly storage: PhotoStorage) {}

  /** The family's name and photo ids, oldest first. */
  @Get()
  @UseGuards(FamilyViewerGuard)
  async list(@CurrentFamily() family: FamilyRecord) {
    const photos = await this.storage.list(family.id);
    return {
      family: { name: family.name },
      photos: photos.map(({ id }) => ({ id })),
    };
  }

  @Get(':id')
  @UseGuards(FamilyViewerGuard)
  async read(
    @CurrentFamily() family: FamilyRecord,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const photo = await this.storage.read(family.id, id);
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
  @UseGuards(FamilyAdminGuard)
  @UseInterceptors(
    FileInterceptor('photo', {
      limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
    }),
  )
  async upload(
    @CurrentFamily() family: FamilyRecord,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Send the photo as "photo"');
    const contentType = detectImageType(file.buffer);
    if (!contentType) {
      throw new BadRequestException('Only JPEG, PNG or WebP photos');
    }
    if ((await this.storage.list(family.id)).length >= MAX_PHOTOS) {
      throw new ConflictException(`There are already ${MAX_PHOTOS} photos`);
    }
    const id = randomUUID();
    await this.storage.save(family.id, id, file.buffer, contentType);
    return { id };
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(FamilyAdminGuard)
  async remove(
    @CurrentFamily() family: FamilyRecord,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    await this.storage.remove(family.id, id);
  }
}
