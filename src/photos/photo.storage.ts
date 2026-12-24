import { Injectable } from '@nestjs/common';
import { del, get, list, put } from '@vercel/blob';
import { Readable } from 'stream';

const PREFIX = 'photos/';

export type StoredPhoto = { id: string; uploadedAt: Date };
export type PhotoContent = { stream: Readable; contentType: string };

/**
 * Family photos in the private Vercel Blob store (BLOB_READ_WRITE_TOKEN).
 * Private blobs have no public URL: they're only served by PhotosController.
 */
@Injectable()
export class PhotoStorage {
  async list(): Promise<StoredPhoto[]> {
    const photos: StoredPhoto[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: PREFIX, cursor });
      for (const blob of page.blobs) {
        photos.push({
          id: blob.pathname.slice(PREFIX.length),
          uploadedAt: blob.uploadedAt,
        });
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    return photos.sort(
      (a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime(),
    );
  }

  async read(id: string): Promise<PhotoContent | null> {
    const result = await get(PREFIX + id, { access: 'private' });
    if (!result || result.statusCode !== 200) return null;
    return {
      stream: Readable.fromWeb(result.stream as never),
      contentType: result.blob.contentType,
    };
  }

  async save(id: string, data: Buffer, contentType: string): Promise<void> {
    await put(PREFIX + id, data, {
      access: 'private',
      contentType,
      addRandomSuffix: false,
    });
  }

  async remove(id: string): Promise<void> {
    await del(PREFIX + id);
  }
}
