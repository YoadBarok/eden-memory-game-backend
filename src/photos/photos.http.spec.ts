import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Readable } from 'stream';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import { DatabaseService } from '../database/database.service';
import { MAX_PHOTOS } from './photos.controller';
import { PhotoStorage } from './photo.storage';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9]);

/** In-memory stand-in for the private Blob store. */
const createFakeStorage = () => {
  const files = new Map<string, { data: Buffer; contentType: string }>();
  const storage: Partial<PhotoStorage> = {
    list: async () =>
      [...files.keys()].map((id, i) => ({ id, uploadedAt: new Date(i) })),
    read: async (id) => {
      const file = files.get(id);
      return file
        ? { stream: Readable.from(file.data), contentType: file.contentType }
        : null;
    },
    save: async (id, data, contentType) => {
      files.set(id, { data, contentType });
    },
    remove: async (id) => {
      files.delete(id);
    },
  };
  return { files, storage };
};

describe('Family photos API', () => {
  let app: INestApplication;
  let fake: ReturnType<typeof createFakeStorage>;

  beforeEach(async () => {
    process.env.FAMILY_CODE = 'blue-bunny';
    process.env.ADMIN_TOKEN = 'admin-secret';
    fake = createFakeStorage();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({})
      .overrideProvider(PhotoStorage)
      .useValue(fake.storage)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    delete process.env.FAMILY_CODE;
    delete process.env.ADMIN_TOKEN;
  });

  const http = () => request(app.getHttpServer());
  const upload = (file: Buffer, token = 'admin-secret') =>
    http()
      .post('/photos')
      .set('x-admin-token', token)
      .attach('photo', file, 'photo.jpg');

  it('uploads, lists, serves and deletes photos', async () => {
    const { body } = await upload(JPEG).expect(201);
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/);

    await http()
      .get('/photos')
      .set('x-family-code', 'blue-bunny')
      .expect(200, [{ id: body.id }]);

    const photo = await http()
      .get(`/photos/${body.id}`)
      .set('x-family-code', 'blue-bunny')
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(photo.headers['content-type']).toBe('image/jpeg');
    expect(photo.headers['cache-control']).toContain('private');
    expect(photo.body).toEqual(JPEG);

    await http()
      .delete(`/photos/${body.id}`)
      .set('x-admin-token', 'admin-secret')
      .expect(204);
    expect(fake.files.size).toBe(0);
  });

  it('keeps photos away from anyone without the family code', async () => {
    const { body } = await upload(PNG).expect(201);
    await http().get('/photos').expect(401);
    await http().get('/photos').set('x-family-code', 'wrong').expect(401);
    await http().get(`/photos/${body.id}`).expect(401);
    // The admin token works too (for the photo manager).
    await http()
      .get('/photos')
      .set('x-admin-token', 'admin-secret')
      .expect(200);
  });

  it('is disabled when no codes are configured', async () => {
    delete process.env.FAMILY_CODE;
    delete process.env.ADMIN_TOKEN;
    await http().get('/photos').set('x-family-code', '').expect(403);
  });

  it('only lets the admin upload and delete', async () => {
    await http()
      .post('/photos')
      .set('x-family-code', 'blue-bunny')
      .attach('photo', JPEG, 'p.jpg')
      .expect(401);
    await upload(JPEG, 'wrong').expect(401);
    const { body } = await upload(JPEG).expect(201);
    await http()
      .delete(`/photos/${body.id}`)
      .set('x-family-code', 'blue-bunny')
      .expect(401);
    expect(fake.files.size).toBe(1);
  });

  it('accepts only images, within the limits', async () => {
    await upload(Buffer.from('<script>alert(1)</script>')).expect(400);
    await http()
      .post('/photos')
      .set('x-admin-token', 'admin-secret')
      .expect(400);
    await upload(Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024)])).expect(
      413,
    );
    for (let i = 0; i < MAX_PHOTOS; i++) {
      fake.files.set(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, {
        data: JPEG,
        contentType: 'image/jpeg',
      });
    }
    await upload(JPEG).expect(409);
  });

  it('answers 404 for unknown photos and 400 for malformed ids', async () => {
    await http()
      .get('/photos/00000000-0000-4000-8000-000000000000')
      .set('x-family-code', 'blue-bunny')
      .expect(404);
    await http()
      .get('/photos/nope')
      .set('x-family-code', 'blue-bunny')
      .expect(400);
  });
});
