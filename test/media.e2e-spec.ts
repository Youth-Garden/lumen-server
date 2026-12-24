import { randomBytes, randomUUID } from 'crypto';
import { mkdtemp, readdir, rm } from 'fs/promises';
import { tmpdir } from 'os';
import * as path from 'path';
import sharp from 'sharp';
import { SystemRole } from '../src/contexts/iam/domain/enums/system-role.enum';
import { AuditLogEntity } from '../src/contexts/iam/infrastructure/entities/audit-log.entity';
import { RoleEntity } from '../src/contexts/iam/infrastructure/entities/role.entity';
import { UserRoleEntity } from '../src/contexts/iam/infrastructure/entities/user-role.entity';
import { MediaPreset } from '../src/contexts/media/domain/enums/media.enum';
import { MediaAssetEntity } from '../src/contexts/media/infrastructure/entities/media-asset.entity';
import { DefinitionEntity } from '../src/contexts/vocabulary/infrastructure/entities/definition.entity';
import { FolderEntity } from '../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { TopicEntity } from '../src/contexts/vocabulary/infrastructure/entities/topic.entity';
import { WordEntity } from '../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { FILE_STORAGE } from '../src/shared/application/ports/file-storage';
import type { IFileStorage } from '../src/shared/application/ports/file-storage';
import {
  MEDIA_LIBRARY,
  MediaKind,
} from '../src/shared/application/ports/media-library';
import type { IMediaLibrary } from '../src/shared/application/ports/media-library';
import {
  createTestApp,
  randomAddress,
  SignedInUser,
  TestApp,
} from './support/test-app';

const MEDIA = '/api/admin/media';
const MB = 1024 * 1024;

interface Asset {
  id: string;
  url: string;
  fileName: string;
  bytes: number;
  isUsed: boolean;
}

describe('Media library (e2e)', () => {
  let test: TestApp;
  let directory: string;
  let editor: SignedInUser;
  let marketing: SignedInUser;
  let storage: IFileStorage;

  beforeAll(async () => {
    directory = await mkdtemp(path.join(tmpdir(), 'lumen-media-'));
    process.env.MEDIA_DIRECTORY = directory;
    test = await createTestApp();
    storage = test.app.get(FILE_STORAGE, { strict: false });
    editor = await signInAs(SystemRole.CONTENT);
    marketing = await signInAs(SystemRole.MARKETING);
  });

  afterEach(() => jest.restoreAllMocks());

  afterAll(async () => {
    await test?.close();
    delete process.env.MEDIA_DIRECTORY;
    await rm(directory, { recursive: true, force: true });
  });

  const signInAs = async (code: SystemRole) => {
    const user = await test.signIn(`${randomUUID()}@example.com`);
    const role = await test.dataSource
      .getRepository(RoleEntity)
      .findOneByOrFail({ code });
    await test.dataSource
      .getRepository(UserRoleEntity)
      .insert({ userId: user.id, roleId: role.id });
    return user;
  };
  const assets = () => test.dataSource.getRepository(MediaAssetEntity);
  const storedFiles = async () =>
    (await readdir(directory, { recursive: true, withFileTypes: true })).filter(
      (entry) => entry.isFile(),
    ).length;
  const picture = () =>
    sharp(randomBytes(20 * 20 * 3), {
      raw: { width: 20, height: 20, channels: 3 },
    })
      .png()
      .toBuffer();
  const mp3 = () => {
    const frame = randomBytes(417);
    frame.set([0xff, 0xfb, 0x90, 0x00]);
    return Buffer.concat([frame, frame, frame]);
  };
  const call = (
    method: 'GET' | 'DELETE',
    url: string,
    user: SignedInUser = editor,
  ) =>
    test.app.inject({
      method,
      url: `${MEDIA}${url}`,
      headers: { ...user.headers, 'x-forwarded-for': randomAddress() },
    });
  const send = async (form: FormData, user: SignedInUser) => {
    const body = new Response(form);
    return test.app.inject({
      method: 'POST',
      url: MEDIA,
      headers: {
        ...user.headers,
        'x-forwarded-for': randomAddress(),
        'content-type': body.headers.get('content-type') ?? '',
      },
      payload: Buffer.from(await body.arrayBuffer()),
    });
  };
  const upload = (
    content: Buffer,
    preset: string | null = MediaPreset.WORD_IMAGE,
    user = editor,
    fileName = 'picture.png',
  ) => {
    const form = new FormData();
    if (preset !== null) form.set('preset', preset);
    form.set('file', new Blob([new Uint8Array(content)]), fileName);
    return send(form, user);
  };
  const uploaded = async (...args: Parameters<typeof upload>) => {
    const response = await upload(...args);
    expect(response.statusCode).toBe(201);
    return response.json<{ data: Asset }>().data;
  };
  const list = async (query: string) => {
    const response = await call('GET', query);
    expect(response.statusCode).toBe(200);
    return response.json<{ data: { items: Asset[] } }>().data.items;
  };

  it('should store a picture and serve it', async () => {
    const asset = await uploaded(
      await picture(),
      MediaPreset.WORD_IMAGE,
      editor,
      '../../Ảnh con mèo.png',
    );

    expect(asset).toEqual({
      id: expect.any(String) as string,
      kind: 'IMAGE',
      preset: 'WORD_IMAGE',
      url: expect.stringMatching(
        /^http:\/\/localhost:\d+\/media\/library\/[0-9a-f-]{36}\.webp$/,
      ) as string,
      fileName: 'Ảnh con mèo.png',
      mimeType: 'image/webp',
      bytes: expect.any(Number) as number,
      width: 20,
      height: 20,
      createdAt: expect.any(String) as string,
      isUsed: false,
    });
    const file = await test.app.inject(new URL(asset.url).pathname);
    expect(file.statusCode).toBe(200);
    expect(file.headers['content-type']).toBe('image/webp');
    expect(file.rawPayload).toHaveLength(asset.bytes);
    const stored = await assets().findOneByOrFail({ id: asset.id });
    expect(stored.createdBy).toBe(editor.id);
  });

  it('should store audio unchanged', async () => {
    const content = mp3();

    const asset = await uploaded(content, MediaPreset.WORD_AUDIO);

    const file = await test.app.inject(new URL(asset.url).pathname);
    expect(file.headers['content-type']).toBe('audio/mpeg');
    expect(file.rawPayload.equals(content)).toBe(true);
  });

  it('should read the two parts in any order', async () => {
    const form = new FormData();
    form.set('file', new Blob([new Uint8Array(await picture())]), 'a.png');
    form.set('preset', MediaPreset.WORD_IMAGE);

    expect((await send(form, editor)).statusCode).toBe(201);
  });

  it('should refuse a wrong upload and store nothing', async () => {
    const [rows, files] = [await assets().count(), await storedFiles()];
    const good = await picture();
    const outcome = async (...args: Parameters<typeof upload>) => {
      const response = await upload(...args);
      return [response.statusCode, response.json<{ code: string }>().code];
    };
    const invalid = [400, 'MEDIA_INVALID_FILE'];
    const tooLarge = [413, 'MEDIA_TOO_LARGE'];

    expect(await outcome(Buffer.from('<script>'))).toEqual(invalid);
    expect(await outcome(Buffer.from('<svg/>'))).toEqual(invalid);
    expect(await outcome(good.subarray(0, 300))).toEqual(invalid);
    expect(await outcome(Buffer.alloc(0))).toEqual(invalid);
    expect(await outcome(good, MediaPreset.WORD_AUDIO)).toEqual(invalid);
    expect(await outcome(mp3())).toEqual(invalid);
    expect(await outcome(Buffer.alloc(5 * MB + 1))).toEqual(tooLarge);
    expect(await outcome(Buffer.alloc(MB + 1), MediaPreset.WORD_AUDIO)).toEqual(
      tooLarge,
    );
    expect(await outcome(good, null)).toEqual([400, 'VALIDATION_ERROR']);
    expect(await outcome(good, 'OTHER')).toEqual([400, 'VALIDATION_ERROR']);

    const twoFiles = new FormData();
    twoFiles.set('preset', MediaPreset.WORD_IMAGE);
    twoFiles.append('file', new Blob([new Uint8Array(good)]), 'a.png');
    twoFiles.append('file', new Blob([new Uint8Array(good)]), 'b.png');
    expect((await send(twoFiles, editor)).statusCode).toBe(400);
    const notMultipart = await test.app.inject({
      method: 'POST',
      url: MEDIA,
      headers: editor.headers,
      payload: { preset: MediaPreset.WORD_IMAGE },
    });
    expect(notMultipart.statusCode).toBe(400);

    expect(await assets().count()).toBe(rows);
    expect(await storedFiles()).toBe(files);
  });

  it('should keep one asset for the same file and preset', async () => {
    const content = await picture();
    const files = await storedFiles();

    const first = await uploaded(content);
    const again = await Promise.all(
      Array.from({ length: 5 }, () => uploaded(content)),
    );
    expect(new Set(again.map(({ id }) => id))).toEqual(new Set([first.id]));
    expect(await storedFiles()).toBe(files + 1);

    const other = await uploaded(content, MediaPreset.TOPIC_IMAGE);
    expect(other.id).not.toBe(first.id);
  });

  it('should keep one asset when the same new file arrives five times at once', async () => {
    const content = await picture();
    const files = await storedFiles();

    const results = await Promise.all(
      Array.from({ length: 5 }, () => uploaded(content)),
    );

    expect(new Set(results.map(({ id }) => id)).size).toBe(1);
    expect(await storedFiles()).toBe(files + 1);
  });

  it('should let Marketing upload only banner pictures', async () => {
    const content = await picture();
    for (const preset of Object.values(MediaPreset)) {
      const response = await upload(content, preset, marketing);
      expect(response.statusCode).toBe(
        preset === MediaPreset.BANNER_IMAGE ? 201 : 403,
      );
    }
    const learner = await test.signIn(`${randomUUID()}@example.com`);
    const response = await upload(content, MediaPreset.BANNER_IMAGE, learner);
    expect(response.statusCode).toBe(403);
    expect((await call('GET', '', learner)).statusCode).toBe(403);
  });

  it('should answer 502 and keep nothing when storing fails', async () => {
    jest
      .spyOn(storage, 'uploadFile')
      .mockRejectedValueOnce(new Error('disk full'));
    const content = await picture();
    const rows = await assets().count();

    const failed = await upload(content);

    expect(failed.statusCode).toBe(502);
    expect(failed.json()).toMatchObject({ code: 'MEDIA_STORAGE_FAILED' });
    expect(await assets().count()).toBe(rows);
    await uploaded(content);
  });

  describe('use and deletion', () => {
    it('should list every use and refuse to delete a used file', async () => {
      const [image, audio, cover, unused] = [
        await uploaded(await picture()),
        await uploaded(mp3(), MediaPreset.WORD_AUDIO),
        await uploaded(await picture(), MediaPreset.FOLDER_COVER),
        await uploaded(
          await picture(),
          MediaPreset.WORD_IMAGE,
          editor,
          'zz_100%.png',
        ),
      ];
      const word = await test.dataSource.getRepository(WordEntity).save({
        term: `cat-${randomUUID()}`,
        imageUrl: image.url,
        audioUkUrl: audio.url,
      });
      const homograph = await test.dataSource.getRepository(WordEntity).save({
        term: `lead-${randomUUID()}`,
      });
      await test.dataSource.getRepository(DefinitionEntity).save({
        wordId: homograph.id,
        partOfSpeech: 'noun',
        meaning: { en: 'a metal' },
        pronunciation: {
          phoneticUs: null,
          phoneticUk: null,
          audioUsUrl: audio.url,
          audioUkUrl: audio.url,
          sources: {},
        },
      });
      const folders = test.dataSource.getRepository(FolderEntity);
      const system = await folders.save({
        name: { en: 'Animals', vi: 'Động vật' },
        isSystem: true,
        authorId: editor.id,
        imageUrl: cover.url,
      });
      await folders.save({
        name: { en: 'Private' },
        isSystem: false,
        authorId: editor.id,
        imageUrl: unused.url,
      });
      const topic = await test.dataSource.getRepository(TopicEntity).save({
        folderId: system.id,
        name: { en: 'Pets', vi: 'Thú cưng' },
        imageUrl: image.url,
      });
      const usages = async ({ id }: Asset) =>
        (await call('GET', `/${id}`)).json<{ data: { usages: object[] } }>()
          .data.usages;

      expect(await usages(image)).toEqual([
        { type: 'TOPIC', id: topic.id, label: topic.name },
        { type: 'WORD', id: word.id, label: { en: word.term } },
      ]);
      expect(await usages(audio)).toHaveLength(2);
      expect(await usages(cover)).toEqual([
        { type: 'FOLDER', id: system.id, label: system.name },
      ]);
      expect(await usages(unused)).toEqual([]);

      const usedIds = (await list('?used=true&limit=100')).map(({ id }) => id);
      expect(usedIds).toEqual([cover.id, audio.id, image.id]);
      const free = await list('?used=false&limit=100');
      expect(free.every(({ isUsed }) => !isUsed)).toBe(true);
      expect(free.map(({ id }) => id)).toContain(unused.id);
      expect(await list(`?search=${encodeURIComponent('ZZ_100%')}`)).toEqual([
        expect.objectContaining({ id: unused.id }),
      ]);
      expect((await list('?kind=AUDIO&used=true')).map(({ id }) => id)).toEqual(
        [audio.id],
      );
      const sizes = (await list('?sort=bytes&limit=100')).map(
        ({ bytes }) => bytes,
      );
      expect(sizes).toEqual([...sizes].sort((a, b) => a - b));

      const files = await storedFiles();
      const refused = await call('DELETE', `/${image.id}`);
      expect(refused.statusCode).toBe(409);
      expect(refused.json()).toMatchObject({ code: 'MEDIA_IN_USE' });
      expect(await storedFiles()).toBe(files);

      expect((await call('DELETE', `/${unused.id}`)).statusCode).toBe(200);
      expect(await storedFiles()).toBe(files - 1);
      expect((await call('GET', `/${unused.id}`)).statusCode).toBe(404);
      expect((await call('DELETE', `/${unused.id}`)).statusCode).toBe(404);
      const logs = await test.dataSource
        .getRepository(AuditLogEntity)
        .find({ where: { targetId: unused.id }, order: { createdAt: 'ASC' } });
      expect(
        logs.map(({ action, targetLabel, actorId }) => ({
          action,
          targetLabel,
          actorId,
        })),
      ).toEqual([
        {
          action: 'media.upload',
          targetLabel: 'zz_100%.png',
          actorId: editor.id,
        },
        {
          action: 'media.delete',
          targetLabel: 'zz_100%.png',
          actorId: editor.id,
        },
      ]);
    });

    it('should keep the deletion when the file cannot be removed', async () => {
      const asset = await uploaded(await picture());
      const deleteFile = jest
        .spyOn(storage, 'deleteFile')
        .mockRejectedValue(new Error('storage down'));

      expect((await call('DELETE', `/${asset.id}`)).statusCode).toBe(200);

      expect(deleteFile).toHaveBeenCalledTimes(3);
      expect((await call('GET', `/${asset.id}`)).statusCode).toBe(404);
    });

    it('should not let Marketing delete', async () => {
      const asset = await uploaded(await picture());

      const response = await call('DELETE', `/${asset.id}`, marketing);

      expect(response.statusCode).toBe(403);
    });

    it.each([
      '?kind=VIDEO',
      '?used=yes',
      '?sort=fileName',
      '?limit=101',
      '/abc',
    ])('should answer 400 to %s', async (url) => {
      expect((await call('GET', url)).statusCode).toBe(400);
    });
  });

  describe('addresses in other content', () => {
    const library = () =>
      test.app.get<IMediaLibrary>(MEDIA_LIBRARY, { strict: false });
    const requireAssets = (kind: MediaKind, urls: string[]) =>
      test.dataSource.transaction((manager) =>
        library().requireAssets(manager, kind, urls),
      );

    it('should accept only files of the right kind from the library', async () => {
      const image = await uploaded(await picture());
      const notAllowed = { code: 'MEDIA_NOT_ALLOWED', httpStatus: 400 };

      await requireAssets(MediaKind.IMAGE, []);
      await requireAssets(MediaKind.IMAGE, [image.url, image.url]);
      await expect(
        requireAssets(MediaKind.AUDIO, [image.url]),
      ).rejects.toMatchObject(notAllowed);
      await expect(
        requireAssets(MediaKind.IMAGE, [image.url, 'https://evil.test/a.webp']),
      ).rejects.toMatchObject(notAllowed);
    });

    it('should not delete a file that an open transaction starts to use', async () => {
      const image = await uploaded(await picture());
      let deletion: ReturnType<typeof call> | undefined;

      await test.dataSource.transaction(async (manager) => {
        await library().requireAssets(manager, MediaKind.IMAGE, [image.url]);
        deletion = call('DELETE', `/${image.id}`);
        void deletion.then(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 300));
        await manager
          .getRepository(WordEntity)
          .save({ term: `late-${randomUUID()}`, imageUrl: image.url });
      });

      expect((await deletion)?.statusCode).toBe(409);
    });
  });
});
