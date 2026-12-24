import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Inject } from '@nestjs/common';
import { CreateVocabularyWordCommand } from './create-vocabulary-word.command';
import { toDefinitions } from './definition-input';
import type { IVocabularyWordRepository } from '../../domain/repositories/vocabulary-word.repository.interface';
import { VOCABULARY_WORD_REPOSITORY } from '../../domain/repositories/vocabulary-word.repository.interface';
import { VocabularyWord } from '../../domain/aggregates/vocabulary-word.aggregate';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import { toWordAuditEntry, toWordAuditSnapshot } from './word-audit-entry';

@CommandHandler(CreateVocabularyWordCommand)
export class CreateVocabularyWordHandler implements ICommandHandler<
  CreateVocabularyWordCommand,
  string
> {
  constructor(
    @Inject(VOCABULARY_WORD_REPOSITORY)
    private readonly repository: IVocabularyWordRepository,
  ) {}

  async execute(command: CreateVocabularyWordCommand): Promise<string> {
    const existingWord = await this.repository.findByTerm(command.term);
    if (existingWord) {
      throw new AppException(VocabEx.WordAlreadyExists);
    }

    const word = VocabularyWord.create(
      command.term,
      command.phonetic ?? null,
      command.audioUrl ?? null,
      command.cefrLevel ?? null,
      toDefinitions(command.definitions, []),
      null,
      command.audioUsUrl ?? null,
      command.audioUkUrl ?? null,
      command.phoneticUs ?? null,
      command.phoneticUk ?? null,
    );

    await this.repository.save(
      word,
      toWordAuditEntry(
        Permission.VOCABULARY_CREATE,
        word,
        null,
        toWordAuditSnapshot(word),
      ),
    );

    return word.id;
  }
}
