import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { randomUUID } from 'crypto';
import {
  buildReportClosedNotification,
  CloseReportStatus,
  ContentReportReason,
} from '../../../domain/content-report';
import {
  CloseWordReportsDto,
  CreateContentReportDto,
  ListAdminReportsDto,
} from '../content-report.dto';

describe('Content report DTOs and notifications', () => {
  it('should require a note when reason is OTHER and allow omitting note otherwise', async () => {
    const validMeaning = plainToInstance(CreateContentReportDto, {
      wordId: randomUUID(),
      reason: ContentReportReason.MEANING,
    });
    expect(await validate(validMeaning)).toHaveLength(0);

    const missingOtherNote = plainToInstance(CreateContentReportDto, {
      wordId: randomUUID(),
      reason: ContentReportReason.OTHER,
    });
    expect((await validate(missingOtherNote)).length).toBeGreaterThan(0);

    const validOther = plainToInstance(CreateContentReportDto, {
      wordId: randomUUID(),
      reason: ContentReportReason.OTHER,
      note: 'Wrong audio clip',
    });
    expect(await validate(validOther)).toHaveLength(0);
  });

  it('should validate admin report list sorts and close payload', async () => {
    const badSort = plainToInstance(ListAdminReportsDto, { sort: 'wordId' });
    expect((await validate(badSort)).length).toBeGreaterThan(0);

    const validClose = plainToInstance(CloseWordReportsDto, {
      wordId: randomUUID(),
      status: CloseReportStatus.FIXED,
      seenLatestAt: new Date().toISOString(),
    });
    expect(await validate(validClose)).toHaveLength(0);
  });

  it('should format bilingual notifications matching spec copy', () => {
    const fixed = buildReportClosedNotification(
      'apple',
      CloseReportStatus.FIXED,
    );
    expect(fixed.description.vi).toBe(
      'Đã sửa từ “apple”. Cảm ơn bạn đã báo lỗi.',
    );
    expect(fixed.description.en).toBe(
      '“apple” has been corrected. Thank you for reporting it.',
    );

    const rejected = buildReportClosedNotification(
      'apple',
      CloseReportStatus.REJECTED,
    );
    expect(rejected.description.vi).toBe(
      'Lumen đã xem lại từ “apple” và giữ nguyên nội dung.',
    );
    expect(rejected.description.en).toBe(
      'We checked “apple” and kept it as it is.',
    );
  });
});
