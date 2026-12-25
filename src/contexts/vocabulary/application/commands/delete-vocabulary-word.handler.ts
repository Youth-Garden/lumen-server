import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { DeleteVocabularyWordCommand } from './delete-vocabulary-word.command';
import { toWordAuditSnapshot } from './word-audit-entry';

@CommandHandler(DeleteVocabularyWordCommand)
export class DeleteVocabularyWordHandler implements ICommandHandler<
  DeleteVocabularyWordCommand,
  void
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  async execute({ wordId }: DeleteVocabularyWordCommand): Promise<void> {
    await this.words.change(async (changes) => {
      const word = await changes.findById(wordId);
      if (!word) throw new AppException(VocabEx.WordNotFound);
      await changes.delete(word, {
        action: Permission.VOCABULARY_DELETE,
        targetType: AuditTargetType.WORD,
        targetId: word.id,
        targetLabel: word.term,
        before: toWordAuditSnapshot(word),
        after: null,
      });
    });
  }
}
