import { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyRequest } from 'fastify';
import { Permission } from '../../../../../shared/constants/enums';
import { ExceptionsFilter } from '../../../../../shared/presentation/filters/exception.filter';
import { PermissionsGuard } from '../../../../../shared/presentation/guards/permissions.guard';
import { createValidationPipe } from '../../../../../shared/presentation/pipes/validation.pipe';
import { VocabularyController } from '../vocabulary.controller';

const ID = '123e4567-e89b-42d3-a456-426614174000';
const WORDS = '/vocabulary/words';
const WORD_PERMISSIONS = [
  Permission.VOCABULARY_CREATE,
  Permission.VOCABULARY_UPDATE,
  Permission.VOCABULARY_DELETE,
];

class HeaderAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    request.user = {
      userId: 'user-1',
      sessionId: 'session-1',
      isAdmin: false,
      permissions: request.headers.staff === 'true' ? WORD_PERMISSIONS : [],
    };
    return true;
  }
}

describe('VocabularyController', () => {
  let app: NestFastifyApplication;
  const commandBus = { execute: jest.fn() };
  const queryBus = { execute: jest.fn() };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [VocabularyController],
      providers: [
        { provide: CommandBus, useValue: commandBus },
        { provide: QueryBus, useValue: queryBus },
      ],
    }).compile();
    app = module.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.useGlobalGuards(
      new HeaderAuthGuard(),
      new PermissionsGuard(new Reflector()),
    );
    app.useGlobalPipes(createValidationPipe());
    app.useGlobalFilters(new ExceptionsFilter());
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    jest.resetAllMocks();
    commandBus.execute.mockResolvedValue(ID);
  });

  const pronunciation = {
    phoneticUs: '/us/',
    phoneticUk: '/uk/',
    audioUsUrl: 'https://audio.com/us.mp3',
    audioUkUrl: 'https://audio.com/uk.mp3',
  };
  const wordRequests = [
    {
      method: 'POST' as const,
      url: WORDS,
      payload: { term: 'apple', definitions: [], ...pronunciation },
    },
    { method: 'PUT' as const, url: `${WORDS}/${ID}`, payload: pronunciation },
    { method: 'DELETE' as const, url: `${WORDS}/${ID}` },
  ];

  it.each(wordRequests)(
    'should reject $method word without the permission',
    async (request) => {
      const response = await app.inject({
        ...request,
        headers: { staff: 'false' },
      });

      expect(response.statusCode).toBe(403);
      expect(response.json()).toMatchObject({ code: 'FORBIDDEN' });
      expect(commandBus.execute).not.toHaveBeenCalled();
    },
  );

  it.each(wordRequests)(
    'should run $method word with the permission',
    async (request) => {
      const response = await app.inject({
        ...request,
        headers: { staff: 'true' },
      });

      expect(response.statusCode).toBeLessThan(300);
      expect(commandBus.execute).toHaveBeenCalledTimes(1);
    },
  );

  it.each(wordRequests.slice(0, 2))(
    'should pass US and UK pronunciation on $method',
    async (request) => {
      await app.inject({ ...request, headers: { staff: 'true' } });

      expect(commandBus.execute).toHaveBeenCalledWith(
        expect.objectContaining(pronunciation),
      );
    },
  );

  describe.each(wordRequests.slice(0, 2))('$method word term', (request) => {
    const send = (term: unknown) =>
      app.inject({
        ...request,
        payload: { ...request.payload, term },
        headers: { staff: 'true' },
      });

    it.each(['', '   ', '\t\n', 'a'.repeat(101), 5, null])(
      'should reject %j',
      async (term) => {
        const response = await send(term);

        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({
          code: 'VALIDATION_ERROR',
          errors: [{ field: 'term' }],
        });
        expect(commandBus.execute).not.toHaveBeenCalled();
      },
    );

    it.each([
      [' new term ', 'new term'],
      [' qa  zebra ', 'qa zebra'],
      [` ${'a'.repeat(100)} `, 'a'.repeat(100)],
    ])('should clean %j before saving', async (term, expected) => {
      const response = await send(term);

      expect(response.statusCode).toBeLessThan(300);
      expect(commandBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({ term: expected }),
      );
    });
  });

  it.each([
    ['GET', `${WORDS}/abc`],
    ['PUT', `${WORDS}/abc`],
    ['DELETE', `${WORDS}/abc`],
    ['GET', `${WORDS}/folders/abc`],
    ['GET', `${WORDS}/folders/abc/topics`],
    ['GET', `${WORDS}/folders/abc/words`],
    ['PUT', `${WORDS}/folders/abc`],
    ['DELETE', `${WORDS}/folders/abc`],
    ['DELETE', `${WORDS}/flashcards/abc`],
  ] as const)(
    'should return 400 for %s %s when id is not a uuid',
    async (method, url) => {
      const response = await app.inject({
        method,
        url,
        payload: method === 'PUT' ? {} : undefined,
        headers: { staff: 'true' },
      });

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field: 'id' }],
      });
      expect(commandBus.execute).not.toHaveBeenCalled();
      expect(queryBus.execute).not.toHaveBeenCalled();
    },
  );

  const review = { flashcardId: ID, isCorrect: true };

  it.each([
    ['is empty', [], 'reviews'],
    ['repeats a card', [review, review], 'reviews'],
    ['misses isCorrect', [{ flashcardId: ID }], 'reviews.0.isCorrect'],
    [
      'has an invalid card id',
      [{ ...review, flashcardId: 'abc' }],
      'reviews.0.flashcardId',
    ],
    ['has a null item', [null, null], 'reviews'],
    ['exceeds 500 items', Array<unknown>(501).fill(review), 'reviews'],
  ])(
    'should reject the review batch when it %s',
    async (_label, reviews, field) => {
      const response = await app.inject({
        method: 'POST',
        url: `${WORDS}/flashcards/review-batch`,
        payload: { reviews },
        headers: { staff: 'false' },
      });

      expect(response.statusCode).toBe(400);
      const body = response.json<{ errors: Array<{ field: string }> }>();
      expect(body.errors.map((error) => error.field)).toContain(field);
      expect(commandBus.execute).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['due?folderId=abc', 400],
    ['due?limit=501', 400],
    ['due?limit=500', 200],
    ['topics?limit=501', 400],
    [`folders/${ID}/words?limit=501`, 400],
    ['?limit=501', 400],
    ['', 200],
    ['?sortBy=createdAt', 200],
    ['?sortBy=term', 200],
    ['?sortBy=cefrLevel', 200],
    ['?sortBy=frequencyRank', 200],
    ['?sortBy=sources', 400],
    ['?sortBy=term;drop', 400],
    ['?sortBy=term&sortBy=createdAt', 400],
  ])('should answer GET %s with %i', async (path, status) => {
    const response = await app.inject({
      method: 'GET',
      url:
        path === '' || path.startsWith('?')
          ? `${WORDS}${path}`
          : `${WORDS}/${path}`,
      headers: { staff: 'false' },
    });

    expect(response.statusCode).toBe(status);
  });

  const folderRequests = [
    { method: 'POST' as const, url: `${WORDS}/folders` },
    { method: 'PUT' as const, url: `${WORDS}/folders/${ID}` },
  ];

  describe.each(folderRequests)('$method folder', (request) => {
    const send = (payload: object) =>
      app.inject({ ...request, payload, headers: { staff: 'false' } });

    it.each([
      ['name', { name: '' }],
      ['name', { name: '   ' }],
      ['name', { name: null }],
      ['name', { name: { en: 'Folder' } }],
      ['name', { name: 'a'.repeat(101) }],
      ['description', { name: 'Folder', description: '' }],
      ['description', { name: 'Folder', description: '  ' }],
      ['description', { name: 'Folder', description: 'a'.repeat(501) }],
    ])('should reject an invalid %s: %j', async (field, payload) => {
      const response = await send(payload);

      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({
        code: 'VALIDATION_ERROR',
        errors: [{ field }],
      });
      expect(commandBus.execute).not.toHaveBeenCalled();
    });

    it('should trim text and accept the longest values', async () => {
      const name = 'a'.repeat(100);
      const description = 'b'.repeat(500);

      const response = await send({
        name: ` ${name} `,
        description: ` ${description} `,
      });

      expect(response.statusCode).toBeLessThan(300);
      expect(commandBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          name: { en: name },
          description: { en: description },
        }),
      );
    });

    it('should keep a name that looks like JSON as text', async () => {
      await send({ name: '{"en": ""}' });

      expect(commandBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({ name: { en: '{"en": ""}' } }),
      );
    });

    it('should pass null to clear the description', async () => {
      await send({ name: 'Folder', description: null });

      expect(commandBus.execute).toHaveBeenCalledWith(
        expect.objectContaining({ description: null }),
      );
    });
  });

  it('should leave out the fields missing from a folder update', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: `${WORDS}/folders/${ID}`,
      payload: {},
      headers: { staff: 'false' },
    });

    expect(response.statusCode).toBe(200);
    expect(commandBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ name: undefined, description: undefined }),
    );
  });

  it('should pass the current user when adding a flashcard', async () => {
    await app.inject({
      method: 'POST',
      url: `${WORDS}/flashcards`,
      payload: { folderId: ID, wordId: ID },
      headers: { staff: 'false' },
    });

    expect(commandBus.execute).toHaveBeenCalledWith(
      expect.objectContaining({ folderId: ID, wordId: ID, userId: 'user-1' }),
    );
  });
});
