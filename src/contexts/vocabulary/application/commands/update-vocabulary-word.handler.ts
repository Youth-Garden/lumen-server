import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import type { IVocabularyWordRepository } from '../../domain/repositories/vocabulary-word.repository.interface';
import { VOCABULARY_WORD_REPOSITORY } from '../../domain/repositories/vocabulary-word.repository.interface';
import { toDefinitions } from './definition-input';
import { UpdateVocabularyWordCommand } from './update-vocabulary-word.command';
import { toWordAuditEntry, toWordAuditSnapshot } from './word-audit-entry';

@CommandHandler(UpdateVocabularyWordCommand)
export class UpdateVocabularyWordHandler implements ICommandHandler<
  UpdateVocabularyWordCommand,
  void
> {
  constructor(
    @Inject(VOCABULARY_WORD_REPOSITORY)
    private readonly repo: IVocabularyWordRepository,
  ) {}

  async execute(command: UpdateVocabularyWordCommand): Promise<void> {
    const word = await this.repo.findById(command.wordId);
    if (!word) {
      throw new AppException(VocabEx.WordNotFound);
    }

    if (command.term && command.term !== word.term) {
      const existing = await this.repo.findByTerm(command.term);
      if (existing && existing.id !== word.id) {
        throw new AppException(VocabEx.WordAlreadyExists);
      }
    }

    const before = toWordAuditSnapshot(word);
    word.update(
      command.term,
      command.phonetic,
      command.audioUrl,
      command.cefrLevel,
      command.definitions
        ? toDefinitions(command.definitions, word.definitions)
        : undefined,
      undefined,
      command.audioUsUrl,
      command.audioUkUrl,
      command.phoneticUs,
      command.phoneticUk,
    );

    await this.repo.save(
      word,
      toWordAuditEntry(
        Permission.VOCABULARY_UPDATE,
        word,
        before,
        toWordAuditSnapshot(word),
      ),
    );
  }
}
