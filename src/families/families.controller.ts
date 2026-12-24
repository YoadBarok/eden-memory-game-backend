import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { AdminTokenGuard } from '../common/admin-token.guard';
import { FamilyRepository } from '../database/family.repository';
import { PhotoStorage } from '../photos/photo.storage';
import { generateAdminCode, generateViewCode, hashCode } from './codes';
import { CreateFamilyDto } from './dto/create-family.dto';

/** New codes for a family, shown to the owner once (only hashes are kept). */
const newCodes = () => {
  const viewCode = generateViewCode();
  const adminCode = generateAdminCode();
  return {
    codes: { viewCode, adminCode },
    hashes: {
      viewCodeHash: hashCode(viewCode),
      adminCodeHash: hashCode(adminCode),
    },
  };
};

/** The owner's family management (`#/families`). Needs ADMIN_TOKEN. */
@Controller('families')
@UseGuards(AdminTokenGuard)
export class FamiliesController {
  constructor(
    private readonly families: FamilyRepository,
    private readonly storage: PhotoStorage,
  ) {}

  @Get()
  async list() {
    const families = await this.families.findAll();
    const withCounts = await Promise.all(
      families.map(async (family) => ({
        ...family,
        photoCount: (await this.storage.list(family.id)).length,
      })),
    );
    return {
      families: withCounts,
      legacyPhotoCount: await this.storage.countLegacy(),
    };
  }

  @Post()
  async create(@Body() { name }: CreateFamilyDto) {
    const { codes, hashes } = newCodes();
    const family = await this.families.create(name.trim(), hashes);
    return { ...family, ...codes };
  }

  /** New codes when one is lost or shared too widely; the old ones stop working. */
  @Post(':id/codes')
  async replaceCodes(@Param('id', new ParseUUIDPipe()) id: string) {
    const { codes, hashes } = newCodes();
    if (!(await this.families.replaceCodes(id, hashes))) {
      throw new NotFoundException('Family not found');
    }
    return codes;
  }

  /** Moves the photos from before families existed into this family. */
  @Post(':id/adopt-legacy-photos')
  async adoptLegacyPhotos(@Param('id', new ParseUUIDPipe()) id: string) {
    if (!(await this.families.findById(id))) {
      throw new NotFoundException('Family not found');
    }
    return { moved: await this.storage.adoptLegacy(id) };
  }
}
