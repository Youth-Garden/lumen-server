import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import type { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import {
  ADMIN_FOLDER_REPOSITORY,
  type IAdminFolderRepository,
  type SaveAdminFolderInput,
  type SaveAdminTopicInput,
} from '../ports/admin-folder.repository';
import type { WordSelection } from '../ports/admin-word.repository';

export class CreateAdminFolderCommand {
  constructor(public readonly input: SaveAdminFolderInput) {}
}

export class UpdateAdminFolderCommand {
  constructor(
    public readonly id: string,
    public readonly version: number,
    public readonly input: SaveAdminFolderInput,
  ) {}
}

export class DeleteAdminFolderCommand {
  constructor(public readonly id: string) {}
}

export class AddFolderWordsCommand {
  constructor(
    public readonly folderId: string,
    public readonly selection: WordSelection,
    public readonly topicId?: string,
  ) {}
}

export class RemoveFolderWordsCommand {
  constructor(
    public readonly folderId: string,
    public readonly selection: WordSelection,
  ) {}
}

export class MoveFolderWordsCommand {
  constructor(
    public readonly folderId: string,
    public readonly selection: WordSelection,
    public readonly topicId: string | null,
  ) {}
}

export class CreateAdminTopicCommand {
  constructor(
    public readonly folderId: string,
    public readonly input: SaveAdminTopicInput,
  ) {}
}

export class UpdateAdminTopicCommand {
  constructor(
    public readonly id: string,
    public readonly version: number,
    public readonly input: SaveAdminTopicInput,
  ) {}
}

export class ReorderTopicsCommand {
  constructor(
    public readonly folderId: string,
    public readonly topicIds: string[],
  ) {}
}

export class DeleteAdminTopicCommand {
  constructor(public readonly id: string) {}
}

@CommandHandler(CreateAdminFolderCommand)
export class CreateAdminFolderHandler implements ICommandHandler<
  CreateAdminFolderCommand,
  string
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({ input }: CreateAdminFolderCommand): Promise<string> {
    return this.folders.createFolder(input);
  }
}

@CommandHandler(UpdateAdminFolderCommand)
export class UpdateAdminFolderHandler implements ICommandHandler<
  UpdateAdminFolderCommand,
  number
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({ id, version, input }: UpdateAdminFolderCommand): Promise<number> {
    return this.folders.updateFolder(id, version, input);
  }
}

@CommandHandler(DeleteAdminFolderCommand)
export class DeleteAdminFolderHandler implements ICommandHandler<
  DeleteAdminFolderCommand,
  void
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({ id }: DeleteAdminFolderCommand): Promise<void> {
    return this.folders.deleteFolder(id);
  }
}

@CommandHandler(AddFolderWordsCommand)
export class AddFolderWordsHandler implements ICommandHandler<
  AddFolderWordsCommand,
  BulkResultResponseDto
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({
    folderId,
    selection,
    topicId,
  }: AddFolderWordsCommand): Promise<BulkResultResponseDto> {
    return this.folders.addWords(folderId, selection, topicId);
  }
}

@CommandHandler(RemoveFolderWordsCommand)
export class RemoveFolderWordsHandler implements ICommandHandler<
  RemoveFolderWordsCommand,
  BulkResultResponseDto
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({
    folderId,
    selection,
  }: RemoveFolderWordsCommand): Promise<BulkResultResponseDto> {
    return this.folders.removeWords(folderId, selection);
  }
}

@CommandHandler(MoveFolderWordsCommand)
export class MoveFolderWordsHandler implements ICommandHandler<
  MoveFolderWordsCommand,
  BulkResultResponseDto
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({
    folderId,
    selection,
    topicId,
  }: MoveFolderWordsCommand): Promise<BulkResultResponseDto> {
    return this.folders.moveWords(folderId, selection, topicId);
  }
}

@CommandHandler(CreateAdminTopicCommand)
export class CreateAdminTopicHandler implements ICommandHandler<
  CreateAdminTopicCommand,
  string
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({ folderId, input }: CreateAdminTopicCommand): Promise<string> {
    return this.folders.createTopic(folderId, input);
  }
}

@CommandHandler(UpdateAdminTopicCommand)
export class UpdateAdminTopicHandler implements ICommandHandler<
  UpdateAdminTopicCommand,
  number
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({ id, version, input }: UpdateAdminTopicCommand): Promise<number> {
    return this.folders.updateTopic(id, version, input);
  }
}

@CommandHandler(ReorderTopicsCommand)
export class ReorderTopicsHandler implements ICommandHandler<
  ReorderTopicsCommand,
  void
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({ folderId, topicIds }: ReorderTopicsCommand): Promise<void> {
    return this.folders.reorderTopics(folderId, topicIds);
  }
}

@CommandHandler(DeleteAdminTopicCommand)
export class DeleteAdminTopicHandler implements ICommandHandler<
  DeleteAdminTopicCommand,
  void
> {
  constructor(
    @Inject(ADMIN_FOLDER_REPOSITORY)
    private readonly folders: IAdminFolderRepository,
  ) {}

  execute({ id }: DeleteAdminTopicCommand): Promise<void> {
    return this.folders.deleteTopic(id);
  }
}

export const ADMIN_FOLDER_COMMAND_HANDLERS = [
  CreateAdminFolderHandler,
  UpdateAdminFolderHandler,
  DeleteAdminFolderHandler,
  AddFolderWordsHandler,
  RemoveFolderWordsHandler,
  MoveFolderWordsHandler,
  CreateAdminTopicHandler,
  UpdateAdminTopicHandler,
  ReorderTopicsHandler,
  DeleteAdminTopicHandler,
];
