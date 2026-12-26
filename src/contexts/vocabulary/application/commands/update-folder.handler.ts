import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { AppException } from '../../../../shared/domain/exceptions';
import { VocabEx } from '../../domain/exceptions/vocabulary.exception';
import type { IFolderRepository } from '../../domain/repositories/folder.repository.interface';
import { FOLDER_REPOSITORY } from '../../domain/repositories/folder.repository.interface';
import { UpdateFolderCommand } from './update-folder.command';

@CommandHandler(UpdateFolderCommand)
export class UpdateFolderHandler implements ICommandHandler<
  UpdateFolderCommand,
  void
> {
  constructor(
    @Inject(FOLDER_REPOSITORY)
    private readonly repo: IFolderRepository,
  ) {}

  async execute(command: UpdateFolderCommand): Promise<void> {
    const isFound = await this.repo.update(command.folderId, (folder) => {
      if (!folder.isVisibleTo(command.userId)) {
        throw new AppException(VocabEx.FolderNotFound);
      }
      if (!folder.isEditableBy(command.userId)) {
        throw new AppException(VocabEx.NotFolderOwner);
      }
      folder.update(command.name, command.description);
    });
    if (!isFound) {
      throw new AppException(VocabEx.FolderNotFound);
    }
  }
}
