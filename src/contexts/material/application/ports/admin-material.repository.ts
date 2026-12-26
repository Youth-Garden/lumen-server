import type { TranslationStatus } from '../../../../shared/constants/enums';
import type { I18nString } from '../../../../shared/domain/types/translation.type';
import type { SortOrder } from '../../../../shared/presentation/dtos/pagination.dto';
import type { MaterialLevel } from '../../domain/enums/material.enum';
import type { AdminMaterialSort } from '../dtos/admin-material.dto';
import type {
  AdminMaterialDetailResponseDto,
  AdminMaterialListResponseDto,
} from '../responses/admin-material.response.dto';

export interface AdminMaterialFilter {
  search?: string;
  level?: MaterialLevel[];
  status?: TranslationStatus[];
  sort?: AdminMaterialSort;
  sortOrder?: SortOrder;
}

export interface UpdateAdminMaterialInput {
  callerId: string;
  materialId: string;
  version: number;
  title?: I18nString;
  description?: I18nString | null;
  sentences?: Array<{ id: string; vi: string }>;
  approve?: boolean;
}

export interface IAdminMaterialRepository {
  findAll(
    filter: AdminMaterialFilter,
    page: number,
    limit: number,
  ): Promise<AdminMaterialListResponseDto>;
  findById(id: string): Promise<AdminMaterialDetailResponseDto | null>;
  update(input: UpdateAdminMaterialInput): Promise<number>;
}

export const ADMIN_MATERIAL_REPOSITORY = Symbol('ADMIN_MATERIAL_REPOSITORY');
