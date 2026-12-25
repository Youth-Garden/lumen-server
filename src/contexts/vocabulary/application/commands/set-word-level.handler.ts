import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { randomUUID } from 'crypto';
import { AuditTargetType } from '../../../../shared/application/ports/audit-log.writer';
import { Permission } from '../../../../shared/constants/enums';
import { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import {
  ADMIN_WORD_REPOSITORY,
  type IAdminWordRepository,
} from '../ports/admin-word.repository';
import { SetWordLevelCommand } from './set-word-level.command';

@CommandHandler(SetWordLevelCommand)
export class SetWordLevelHandler implements ICommandHandler<
  SetWordLevelCommand,
  BulkResultResponseDto
> {
  constructor(
    @Inject(ADMIN_WORD_REPOSITORY)
    private readonly words: IAdminWordRepository,
  ) {}

  async execute({
    selection,
    level,
  }: SetWordLevelCommand): Promise<BulkResultResponseDto> {
    return this.words.change(async (changes) => {
      const selected = await changes.select(selection);
      const changed = selected.filter(({ cefrLevel }) => cefrLevel !== level);
      const batchId = randomUUID();
      await changes.setLevel(
        changed.map(({ id }) => id),
        level,
        changed.map(({ id, term, cefrLevel }) => ({
          action: Permission.VOCABULARY_UPDATE,
          targetType: AuditTargetType.WORD,
          targetId: id,
          targetLabel: term,
          before: { cefrLevel },
          after: { cefrLevel: level },
          batchId,
        })),
      );
      return {
        changed: changed.length,
        unchanged: selected.length - changed.length,
      };
    });
  }
}
