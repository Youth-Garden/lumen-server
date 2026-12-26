import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { Permission } from '../../../../shared/constants/enums';
import { createEmptyWord } from '../../domain/edit-word';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { applyWordInput } from './apply-word-input';
import { CreateWordCommand } from './create-word.command';
import { toWordAuditEntry } from './word-audit-entry';

@CommandHandler(CreateWordCommand)
export class CreateWordHandler implements ICommandHandler<
  CreateWordCommand,
  string
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  async execute({ input }: CreateWordCommand): Promise<string> {
    return this.words.change(async (changes) => {
      const { word } = await applyWordInput(changes, createEmptyWord(), input);
      await changes.save({
        before: null,
        after: word,
        closesContent: false,
        audit: toWordAuditEntry(Permission.VOCABULARY_CREATE, null, word),
      });
      return word.id;
    });
  }
}
