import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { isDeepStrictEqual } from 'util';
import { Permission } from '../../../../shared/constants/enums';
import { AdminEx, AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { applyWordInput } from './apply-word-input';
import { UpdateWordCommand } from './update-word.command';
import { toWordAuditEntry } from './word-audit-entry';

@CommandHandler(UpdateWordCommand)
export class UpdateWordHandler implements ICommandHandler<
  UpdateWordCommand,
  number
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  /** Returns the version of the word after the edit. */
  async execute({ wordId, version, input }: UpdateWordCommand) {
    return this.words.change(async (changes) => {
      const before = await changes.findById(wordId);
      if (!before) throw new AppException(VocabEx.WordNotFound);
      if (before.version !== version) {
        throw new AppException(AdminEx.VersionConflict);
      }

      const { word, closesContent } = await applyWordInput(
        changes,
        before,
        input,
      );
      if (isDeepStrictEqual(before, word)) return version;

      const after = { ...word, version: version + 1 };
      await changes.save({
        before,
        after,
        closesContent,
        audit: toWordAuditEntry(Permission.VOCABULARY_UPDATE, before, after),
      });
      return after.version;
    });
  }
}
