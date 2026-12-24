import type {
  MaterialLevel,
  MaterialType,
} from '../../domain/enums/material.enum';
import type {
  MaterialListResponseDto,
  MaterialResponseDto,
} from '../responses/material.response.dto';

export const MATERIAL_QUERY_REPOSITORY = Symbol('MATERIAL_QUERY_REPOSITORY');

export interface MaterialFilter {
  type?: MaterialType;
  level?: MaterialLevel;
}

/** Lessons without a slug or without sentences do not exist for learners. */
export interface IMaterialQueryRepository {
  findAll(
    userId: string,
    filter: MaterialFilter,
    page: number,
    limit: number,
  ): Promise<MaterialListResponseDto>;
  findById(userId: string, id: string): Promise<MaterialResponseDto | null>;
}
