import { readdirSync, readFileSync } from 'fs';
import * as path from 'path';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ListAccountsDto } from '../../../../contexts/iam/application/dtos/account.dto';
import { ListAuditLogsDto } from '../../../../contexts/iam/application/dtos/list-audit-logs.dto';
import { ListStaffDto } from '../../../../contexts/iam/application/dtos/role-assignment.dto';
import {
  ListBannersDto,
  ListBroadcastsDto,
  ListCampaignsDto,
} from '../../../../contexts/marketing/application/dtos/marketing.dto';
import { ListAdminMaterialsDto } from '../../../../contexts/material/application/dtos/admin-material.dto';
import { ListMaterialsDto } from '../../../../contexts/material/application/dtos/list-materials.dto';
import { ListMediaDto } from '../../../../contexts/media/application/dtos/list-media.dto';
import { ListNotificationsDto } from '../../../../contexts/notification/application/dtos/list-notifications.dto';
import { GetLeaderboardDto } from '../../../../contexts/progress/application/dtos/get-leaderboard.dto';
import { ListActivitiesDto } from '../../../../contexts/progress/application/dtos/list-activities.dto';
import { ListAdminFoldersDto } from '../../../../contexts/vocabulary/application/dtos/admin-folder.dto';
import { ListAdminReviewsDto } from '../../../../contexts/vocabulary/application/dtos/admin-review.dto';
import { ListAdminWordsDto } from '../../../../contexts/vocabulary/application/dtos/admin-word-filter.dto';
import { ListAdminReportsDto } from '../../../../contexts/vocabulary/application/dtos/content-report.dto';
import { ListFolderFlashcardsDto } from '../../../../contexts/vocabulary/application/dtos/list-folder-flashcards.dto';
import { ListTopicsDto } from '../../../../contexts/vocabulary/application/dtos/list-topics.dto';
import { ListWordsFilterDto } from '../../../../contexts/vocabulary/application/dtos/list-words-filter.dto';
import { AdminListDto } from '../admin-list.dto';
import {
  AdminPaginationDto,
  BaseFilterDto,
  MAX_ADMIN_PAGE_LIMIT,
  MAX_PAGE_LIMIT,
  MAX_PAGE_NUMBER,
  PaginationDto,
} from '../pagination.dto';

type PaginationConstructor = new () => PaginationDto;

const PAGINATED_DTOS: ReadonlyArray<
  readonly [string, PaginationConstructor, number]
> = [
  ['PaginationDto', PaginationDto, MAX_PAGE_LIMIT],
  ['AdminPaginationDto', AdminPaginationDto, MAX_ADMIN_PAGE_LIMIT],
  ['AdminListDto', AdminListDto, MAX_ADMIN_PAGE_LIMIT],
  ['BaseFilterDto', BaseFilterDto, MAX_PAGE_LIMIT],
  ['ListAccountsDto', ListAccountsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListAuditLogsDto', ListAuditLogsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListStaffDto', ListStaffDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListCampaignsDto', ListCampaignsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListBannersDto', ListBannersDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListBroadcastsDto', ListBroadcastsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListAdminMaterialsDto', ListAdminMaterialsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListMediaDto', ListMediaDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListAdminFoldersDto', ListAdminFoldersDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListAdminReportsDto', ListAdminReportsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListAdminReviewsDto', ListAdminReviewsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListAdminWordsDto', ListAdminWordsDto, MAX_ADMIN_PAGE_LIMIT],
  ['ListMaterialsDto', ListMaterialsDto, MAX_PAGE_LIMIT],
  ['ListNotificationsDto', ListNotificationsDto, MAX_PAGE_LIMIT],
  ['GetLeaderboardDto', GetLeaderboardDto, MAX_PAGE_LIMIT],
  ['ListActivitiesDto', ListActivitiesDto, MAX_PAGE_LIMIT],
  ['ListFolderFlashcardsDto', ListFolderFlashcardsDto, MAX_PAGE_LIMIT],
  ['ListTopicsDto', ListTopicsDto, MAX_PAGE_LIMIT],
  ['ListWordsFilterDto', ListWordsFilterDto, MAX_PAGE_LIMIT],
];

function findExtendingDtos(directory: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      results.push(...findExtendingDtos(fullPath));
    } else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      const content = readFileSync(fullPath, 'utf8');
      for (const match of content.matchAll(
        /export\s+class\s+(\w+)\s+extends\s+(?:IntersectionType\([^)]*,\s*)?(?:PaginationDto|AdminPaginationDto|AdminListDto|BaseFilterDto|ListCampaignsDto)\b/g,
      )) {
        results.push(match[1]);
      }
    }
  }
  return results;
}

describe('Paginated DTOs coverage (AC-594)', () => {
  it('should include every DTO in src/ that extends PaginationDto', () => {
    const srcRoot = path.resolve(__dirname, '../../../..');
    const discovered = findExtendingDtos(srcRoot).sort();
    const tested = PAGINATED_DTOS.map(([name]) => name)
      .filter((name) => name !== 'PaginationDto')
      .sort();
    expect(tested).toEqual(discovered);
  });
});

describe.each(PAGINATED_DTOS)('%s', (_name, Dto, maximum) => {
  const errorsFor = (query: object) =>
    validateSync(plainToInstance(Dto, query)).map((error) => error.property);

  it('should use page 1 and 20 items by default', () => {
    expect(plainToInstance(Dto, {})).toMatchObject({ page: 1, limit: 20 });
    expect(errorsFor({})).toEqual([]);
  });

  it('should accept limits from 1 to the maximum', () => {
    expect(errorsFor({ limit: '1' })).toEqual([]);
    expect(errorsFor({ limit: `${maximum}` })).toEqual([]);
  });

  it.each(['-1', '0', '1.5', 'x', '', `${maximum + 1}`])(
    'should refuse the limit "%s" (AC-594)',
    (limit) => {
      expect(errorsFor({ limit })).toContain('limit');
    },
  );

  it('should accept pages from 1 to 1,000,000 (AC-595)', () => {
    expect(errorsFor({ page: '1' })).toEqual([]);
    expect(errorsFor({ page: `${MAX_PAGE_NUMBER}` })).toEqual([]);
  });

  it.each(['-1', '0', '1.5', 'x', '', `${MAX_PAGE_NUMBER + 1}`])(
    'should refuse the page "%s" (AC-595)',
    (page) => {
      expect(errorsFor({ page })).toContain('page');
    },
  );
});
