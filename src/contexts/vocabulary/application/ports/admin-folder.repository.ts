import type { PaginatedResult } from '../../../../shared/domain/interfaces/paginated-result.interface';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { BulkResultResponseDto } from '../../../../shared/presentation/dtos/bulk-result.response.dto';
import type { WordSelection } from './admin-word.repository';

export const ADMIN_FOLDER_REPOSITORY = Symbol('ADMIN_FOLDER_REPOSITORY');

export const ADMIN_FOLDER_SORTS = [
  'name',
  '-name',
  'updatedAt',
  '-updatedAt',
] as const;
export type AdminFolderSort = (typeof ADMIN_FOLDER_SORTS)[number];

export interface AdminFolderPageFilter {
  search?: string;
  sort: AdminFolderSort;
  page: number;
  limit: number;
}

export interface AdminFolderItem {
  id: string;
  name: I18nString;
  category: I18nString | null;
  imageUrl: string | null;
  wordCount: number;
  topicCount: number;
  updatedAt: Date;
  version: number;
}

export interface AdminTopicItem {
  id: string;
  name: I18nString;
  imageUrl: string | null;
  wordCount: number;
  version: number;
}

export interface AdminFolderDetail {
  id: string;
  name: I18nString;
  description: I18nString | null;
  category: I18nString | null;
  imageUrl: string | null;
  wordCount: number;
  updatedAt: Date;
  version: number;
  topics: AdminTopicItem[];
}

export interface FolderDeleteImpact {
  words: number;
  topics: number;
  learners: number;
}

export interface SaveAdminFolderInput {
  name: I18nString;
  description: I18nString | null;
  category: I18nString;
  imageUrl: string | null;
}

export interface SaveAdminTopicInput {
  name: I18nString;
  imageUrl: string | null;
}

export interface IAdminFolderRepository {
  findPage(
    filter: AdminFolderPageFilter,
  ): Promise<PaginatedResult<AdminFolderItem>>;
  findById(id: string): Promise<AdminFolderDetail | null>;
  findImpact(id: string): Promise<FolderDeleteImpact | null>;
  createFolder(input: SaveAdminFolderInput): Promise<string>;
  updateFolder(
    id: string,
    version: number,
    input: SaveAdminFolderInput,
  ): Promise<number>;
  deleteFolder(id: string): Promise<void>;
  addWords(
    folderId: string,
    selection: WordSelection,
    topicId?: string,
  ): Promise<BulkResultResponseDto>;
  removeWords(
    folderId: string,
    selection: WordSelection,
  ): Promise<BulkResultResponseDto>;
  moveWords(
    folderId: string,
    selection: WordSelection,
    topicId: string | null,
  ): Promise<BulkResultResponseDto>;
  createTopic(folderId: string, input: SaveAdminTopicInput): Promise<string>;
  updateTopic(
    id: string,
    version: number,
    input: SaveAdminTopicInput,
  ): Promise<number>;
  reorderTopics(folderId: string, topicIds: string[]): Promise<void>;
  deleteTopic(id: string): Promise<void>;
}
