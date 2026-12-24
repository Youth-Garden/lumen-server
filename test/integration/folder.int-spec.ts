import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { CreateFolderCommand } from '../../src/contexts/vocabulary/application/commands/create-folder.command';
import { DeleteFlashcardCommand } from '../../src/contexts/vocabulary/application/commands/delete-flashcard.command';
import { DeleteFolderCommand } from '../../src/contexts/vocabulary/application/commands/delete-folder.command';
import { UpdateFolderCommand } from '../../src/contexts/vocabulary/application/commands/update-folder.command';
import { GetFolderByIdQuery } from '../../src/contexts/vocabulary/application/queries/get-folder-by-id.query';
import { FolderDetailResponseDto } from '../../src/contexts/vocabulary/application/responses/folder.response.dto';
import { VocabEx } from '../../src/contexts/vocabulary/domain/exceptions/vocabulary.exception';
import { FlashcardEntity } from '../../src/contexts/vocabulary/infrastructure/entities/flashcard.entity';
import { FolderEntity } from '../../src/contexts/vocabulary/infrastructure/entities/folder.entity';
import { WordEntity } from '../../src/contexts/vocabulary/infrastructure/entities/word.entity';
import { VocabularyModule } from '../../src/contexts/vocabulary/vocabulary.module';
import { SharedCqrsModule } from '../../src/shared/application/cqrs/shared-cqrs.module';
import type { I18nString } from '../../src/shared/domain/types/translation.type';
import { createTestDatabase, TestDatabase } from './support/test-database';

const NAME = { en: 'Travel' };
const DESCRIPTION = { en: 'Words for a trip' };

describe('Folders on Postgres', () => {
  const userId = randomUUID();
  let database: TestDatabase;
  let module: TestingModule;
  let dataSource: DataSource;
  let commandBus: CommandBus;
  let folderId: string;

  beforeAll(async () => {
    database = await createTestDatabase();
    module = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          url: database.url,
          autoLoadEntities: true,
          synchronize: false,
        }),
        SharedCqrsModule,
        VocabularyModule,
      ],
    }).compile();
    await module.init();
    dataSource = module.get(DataSource);
    commandBus = module.get(CommandBus);
  });

  afterAll(async () => {
    await module?.close();
    await database?.drop();
  });

  beforeEach(async () => {
    folderId = await commandBus.execute<CreateFolderCommand, string>(
      new CreateFolderCommand(NAME, DESCRIPTION, userId),
    );
  });

  const update = (name?: I18nString, description?: I18nString | null) =>
    commandBus.execute(
      new UpdateFolderCommand(folderId, userId, name, description),
    );

  const read = () =>
    module
      .get(QueryBus)
      .execute<GetFolderByIdQuery, FolderDetailResponseDto>(
        new GetFolderByIdQuery(folderId, userId),
      );

  it('should keep the description when only the name changes', async () => {
    await update({ en: 'Trips' });

    expect(await read()).toMatchObject({
      name: { en: 'Trips' },
      description: DESCRIPTION,
    });
  });

  it('should remove the description when it is null', async () => {
    await update(undefined, null);

    expect(await read()).toMatchObject({ name: NAME, description: null });
  });

  it('should keep both changes when the name and the description are saved at once', async () => {
    await Promise.all(
      Array.from({ length: 5 }, () => [
        update({ en: 'Trips' }),
        update(undefined, { en: 'New description' }),
      ]).flat(),
    );

    expect(await read()).toMatchObject({
      name: { en: 'Trips' },
      description: { en: 'New description' },
    });
  });

  it('should not bring back a folder deleted during an update', async () => {
    await Promise.allSettled([
      update({ en: 'Trips' }),
      commandBus.execute(new DeleteFolderCommand(folderId, userId)),
      update({ en: 'Journeys' }),
    ]);

    expect(
      await dataSource.getRepository(FolderEntity).existsBy({ id: folderId }),
    ).toBe(false);
    await expect(update({ en: 'Trips' })).rejects.toMatchObject({
      code: VocabEx.FolderNotFound.code,
    });
  });

  it('should take a word out of the folder and keep it in the dictionary', async () => {
    const [kept, removed] = await dataSource
      .getRepository(WordEntity)
      .save([{ term: 'ticket' }, { term: 'luggage' }]);
    const [, card] = await dataSource
      .getRepository(FlashcardEntity)
      .save([kept, removed].map((word) => ({ folderId, wordId: word.id })));
    expect((await read()).flashcardCount).toBe(2);

    await commandBus.execute(new DeleteFlashcardCommand(card.id, userId));

    expect((await read()).flashcardCount).toBe(1);
    expect(
      await dataSource.getRepository(WordEntity).existsBy({ id: removed.id }),
    ).toBe(true);
  });
});
