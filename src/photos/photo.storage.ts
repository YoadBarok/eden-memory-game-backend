import { Injectable } from '@nestjs/common';
import { del, get, list, put, rename } from '@vercel/blob';
import { Readable } from 'stream';

/** Where the first, single-family version kept its photos. */
const LEGACY_PREFIX = 'photos/';
const folderOf = (familyId: string) => `families/${familyId}/`;

export type StoredPhoto = { id: string; uploadedAt: Date };
export type PhotoContent = { stream: Readable; contentType: string };

const listFolder = async (prefix: string): Promise<StoredPhoto[]> => {
  const photos: StoredPhoto[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor });
    for (const blob of page.blobs) {
      photos.push({
        id: blob.pathname.slice(prefix.length),
        uploadedAt: blob.uploadedAt,
      });
    }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return photos.sort((a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime());
};

/**
 * Family photos in the private Vercel Blob store (BLOB_READ_WRITE_TOKEN),
 * one folder per family. Private blobs have no public URL: they're only
 * served by PhotosController.
 */
@Injectable()
export class PhotoStorage {
  list(familyId: string): Promise<StoredPhoto[]> {
    return listFolder(folderOf(familyId));
  }

  async read(familyId: string, id: string): Promise<PhotoContent | null> {
    const result = await get(folderOf(familyId) + id, { access: 'private' });
    if (!result || result.statusCode !== 200) return null;
    return {
      stream: Readable.fromWeb(result.stream as never),
      contentType: result.blob.contentType,
    };
  }

  async save(
    familyId: string,
    id: string,
    data: Buffer,
    contentType: string,
  ): Promise<void> {
    await put(folderOf(familyId) + id, data, {
      access: 'private',
      contentType,
      addRandomSuffix: false,
    });
  }

  async remove(familyId: string, id: string): Promise<void> {
    await del(folderOf(familyId) + id);
  }

  /** Photos from before families existed, still waiting for an owner. */
  countLegacy(): Promise<number> {
    return listFolder(LEGACY_PREFIX).then((photos) => photos.length);
  }

  /** Moves those photos into a family's folder; returns how many moved. */
  async adoptLegacy(familyId: string): Promise<number> {
    const photos = await listFolder(LEGACY_PREFIX);
    for (const { id } of photos) {
      await rename(LEGACY_PREFIX + id, folderOf(familyId) + id, {
        access: 'private',
      });
    }
    return photos.length;
  }
}
