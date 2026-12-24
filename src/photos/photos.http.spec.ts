import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import request from 'supertest';
import { AppModule } from '../app.module';
import { configureApp } from '../app.setup';
import { DatabaseService } from '../database/database.service';
import { FamilyRepository } from '../database/family.repository';
import { FamilyRecord } from '../database/records';
import { hashCode } from '../families/codes';
import { MAX_PHOTOS } from './photos.controller';
import { PhotoStorage } from './photo.storage';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9]);
const ADMIN_TOKEN = 'owner-secret';

type File = { data: Buffer; contentType: string };

/** In-memory families and Blob store. */
const createFakes = () => {
  const families: (FamilyRecord & {
    viewCodeHash: string;
    adminCodeHash: string;
  })[] = [];
  const folders = new Map<string, Map<string, File>>();
  const legacy = new Map<string, File>();
  const folder = (familyId: string) => {
    if (!folders.has(familyId)) folders.set(familyId, new Map());
    return folders.get(familyId)!;
  };
  const strip = ({ id, name, createdAt }: FamilyRecord) => ({
    id,
    name,
    createdAt,
  });

  const familyRepository: Partial<FamilyRepository> = {
    create: async (name, codes) => {
      const family = {
        id: randomUUID(),
        name,
        createdAt: new Date(),
        ...codes,
      };
      families.push(family);
      return strip(family);
    },
    findAll: async () => families.map(strip),
    findById: async (id) => {
      const family = families.find((f) => f.id === id);
      return family ? strip(family) : null;
    },
    findByViewCode: async (hash) => {
      const family = families.find((f) => f.viewCodeHash === hash);
      return family ? strip(family) : null;
    },
    findByAdminCode: async (hash) => {
      const family = families.find((f) => f.adminCodeHash === hash);
      return family ? strip(family) : null;
    },
    replaceCodes: async (id, codes) => {
      const family = families.find((f) => f.id === id);
      if (!family) return false;
      Object.assign(family, codes);
      return true;
    },
  };

  const storage: Partial<PhotoStorage> = {
    list: async (familyId) =>
      [...folder(familyId).keys()].map((id, i) => ({
        id,
        uploadedAt: new Date(i),
      })),
    read: async (familyId, id) => {
      const file = folder(familyId).get(id);
      return file
        ? { stream: Readable.from(file.data), contentType: file.contentType }
        : null;
    },
    save: async (familyId, id, data, contentType) => {
      folder(familyId).set(id, { data, contentType });
    },
    remove: async (familyId, id) => {
      folder(familyId).delete(id);
    },
    countLegacy: async () => legacy.size,
    adoptLegacy: async (familyId) => {
      const moved = legacy.size;
      for (const [id, file] of legacy) folder(familyId).set(id, file);
      legacy.clear();
      return moved;
    },
  };

  return { families, folder, legacy, familyRepository, storage };
};

describe('Families and their photos', () => {
  let app: INestApplication;
  let fakes: ReturnType<typeof createFakes>;

  beforeEach(async () => {
    process.env.ADMIN_TOKEN = ADMIN_TOKEN;
    fakes = createFakes();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DatabaseService)
      .useValue({})
      .overrideProvider(FamilyRepository)
      .useValue(fakes.familyRepository)
      .overrideProvider(PhotoStorage)
      .useValue(fakes.storage)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    delete process.env.ADMIN_TOKEN;
  });

  const http = () => request(app.getHttpServer());

  /** Creates a family through the owner API; returns its id and codes. */
  const createFamily = async (name: string) => {
    const { body } = await http()
      .post('/families')
      .set('x-admin-token', ADMIN_TOKEN)
      .send({ name })
      .expect(201);
    return body as { id: string; viewCode: string; adminCode: string };
  };

  const upload = (adminCode: string, file = JPEG) =>
    http()
      .post('/photos')
      .set('x-family-admin-code', adminCode)
      .attach('photo', file, 'photo.jpg');

  const readBytes = (path: string, viewCode: string) =>
    http()
      .get(path)
      .set('x-family-code', viewCode)
      .buffer(true)
      .parse((res, done) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => done(null, Buffer.concat(chunks)));
      });

  describe('owner API', () => {
    it('creates families with readable codes and stores only hashes', async () => {
      const family = await createFamily('  The Baroks ');
      expect(family.viewCode).toMatch(/^[a-z]+-[a-z]+-[a-z]+-\d\d$/);
      expect(family.adminCode).toMatch(/^[a-z0-9]{20}$/);
      expect(fakes.families[0]).toMatchObject({
        name: 'The Baroks',
        viewCodeHash: hashCode(family.viewCode),
        adminCodeHash: hashCode(family.adminCode),
      });
      expect(JSON.stringify(fakes.families)).not.toContain(family.viewCode);
    });

    it('lists families with their photo counts', async () => {
      const family = await createFamily('Baroks');
      await upload(family.adminCode).expect(201);
      fakes.legacy.set(randomUUID(), { data: JPEG, contentType: 'image/jpeg' });
      const { body } = await http()
        .get('/families')
        .set('x-admin-token', ADMIN_TOKEN)
        .expect(200);
      expect(body).toEqual({
        families: [
          expect.objectContaining({
            id: family.id,
            name: 'Baroks',
            photoCount: 1,
          }),
        ],
        legacyPhotoCount: 1,
      });
    });

    it('replaces codes, so the old ones stop working', async () => {
      const family = await createFamily('Baroks');
      const { body } = await http()
        .post(`/families/${family.id}/codes`)
        .set('x-admin-token', ADMIN_TOKEN)
        .expect(201);
      await http()
        .get('/photos')
        .set('x-family-code', family.viewCode)
        .expect(401);
      await http()
        .get('/photos')
        .set('x-family-code', body.viewCode)
        .expect(200);
    });

    it('moves the photos from before families into one family', async () => {
      const id = randomUUID();
      fakes.legacy.set(id, { data: JPEG, contentType: 'image/jpeg' });
      const family = await createFamily('Baroks');
      await http()
        .post(`/families/${family.id}/adopt-legacy-photos`)
        .set('x-admin-token', ADMIN_TOKEN)
        .expect(201, { moved: 1 });
      expect(fakes.folder(family.id).has(id)).toBe(true);
    });

    it('needs the owner token and a sensible name', async () => {
      await http().get('/families').expect(401);
      await http()
        .post('/families')
        .set('x-admin-token', 'wrong')
        .send({ name: 'X' })
        .expect(401);
      for (const name of ['', '   ', 'x'.repeat(41)]) {
        await http()
          .post('/families')
          .set('x-admin-token', ADMIN_TOKEN)
          .send({ name })
          .expect(400);
      }
      await http()
        .post(`/families/${randomUUID()}/codes`)
        .set('x-admin-token', ADMIN_TOKEN)
        .expect(404);
    });
  });

  describe('photos', () => {
    it("uploads, lists, serves and deletes a family's photos", async () => {
      const family = await createFamily('Baroks');
      const { body } = await upload(family.adminCode).expect(201);

      await http()
        .get('/photos')
        .set('x-family-code', family.viewCode)
        .expect(200, { family: { name: 'Baroks' }, photos: [{ id: body.id }] });

      const photo = await readBytes(
        `/photos/${body.id}`,
        family.viewCode,
      ).expect(200);
      expect(photo.headers['content-type']).toBe('image/jpeg');
      expect(photo.headers['cache-control']).toContain('private');
      expect(photo.body).toEqual(JPEG);

      await http()
        .delete(`/photos/${body.id}`)
        .set('x-family-admin-code', family.adminCode)
        .expect(204);
      expect(fakes.folder(family.id).size).toBe(0);
    });

    it('keeps each family to its own photos', async () => {
      const baroks = await createFamily('Baroks');
      const cousins = await createFamily('Cousins');
      const { body } = await upload(baroks.adminCode, PNG).expect(201);

      const { body: theirs } = await http()
        .get('/photos')
        .set('x-family-code', cousins.viewCode)
        .expect(200);
      expect(theirs).toEqual({ family: { name: 'Cousins' }, photos: [] });
      await readBytes(`/photos/${body.id}`, cousins.viewCode).expect(404);
      await http()
        .delete(`/photos/${body.id}`)
        .set('x-family-admin-code', cousins.adminCode)
        .expect(204);
      expect(fakes.folder(baroks.id).size).toBe(1);
    });

    it('keeps photos away from anyone without a family code', async () => {
      const family = await createFamily('Baroks');
      const { body } = await upload(family.adminCode).expect(201);
      await http().get('/photos').expect(401);
      await http().get('/photos').set('x-family-code', 'wrong').expect(401);
      await http().get('/photos').set('x-admin-token', ADMIN_TOKEN).expect(401);
      await http().get(`/photos/${body.id}`).expect(401);
      // Codes are matched without caring about case or spaces.
      await http()
        .get('/photos')
        .set('x-family-code', ` ${family.viewCode.toUpperCase()} `)
        .expect(200);
      // The photo manager code can view too.
      await http()
        .get('/photos')
        .set('x-family-admin-code', family.adminCode)
        .expect(200);
    });

    it("only lets the family's photo manager upload and delete", async () => {
      const family = await createFamily('Baroks');
      await http()
        .post('/photos')
        .set('x-family-code', family.viewCode)
        .attach('photo', JPEG, 'p.jpg')
        .expect(401);
      await http()
        .post('/photos')
        .set('x-admin-token', ADMIN_TOKEN)
        .attach('photo', JPEG, 'p.jpg')
        .expect(401);
      const { body } = await upload(family.adminCode).expect(201);
      await http()
        .delete(`/photos/${body.id}`)
        .set('x-family-code', family.viewCode)
        .expect(401);
      expect(fakes.folder(family.id).size).toBe(1);
    });

    it('accepts only images, within the limits', async () => {
      const family = await createFamily('Baroks');
      await upload(
        family.adminCode,
        Buffer.from('<script>alert(1)</script>'),
      ).expect(400);
      await http()
        .post('/photos')
        .set('x-family-admin-code', family.adminCode)
        .expect(400);
      await upload(
        family.adminCode,
        Buffer.concat([JPEG, Buffer.alloc(3 * 1024 * 1024)]),
      ).expect(413);
      for (let i = 0; i < MAX_PHOTOS; i++) {
        fakes
          .folder(family.id)
          .set(randomUUID(), { data: JPEG, contentType: 'image/jpeg' });
      }
      await upload(family.adminCode).expect(409);
    });

    it('answers 400 for malformed photo ids', async () => {
      const family = await createFamily('Baroks');
      await http()
        .get('/photos/nope')
        .set('x-family-code', family.viewCode)
        .expect(400);
    });
  });
});
