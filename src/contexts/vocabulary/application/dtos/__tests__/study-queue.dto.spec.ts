import { AppException } from '../../../../../shared/domain/exceptions';
import { createValidationPipe } from '../../../../../shared/presentation/pipes/validation.pipe';
import { StudyQueueDto } from '../study-queue.dto';

const FOLDER_ID = 'a1b2c3d4-e5f6-4a8b-9c0d-1e2f3a4b5c6d';
const parse = (query: Record<string, string>): Promise<unknown> =>
  createValidationPipe().transform(query, {
    type: 'query',
    metatype: StudyQueueDto,
  });

describe('StudyQueueDto', () => {
  it('should use the defaults', async () => {
    expect(await parse({ mode: 'LEARN' })).toEqual({
      mode: 'LEARN',
      limit: 20,
      ignoreDailyLimits: false,
    });
  });

  it('should read numbers and booleans from the query string', async () => {
    expect(
      await parse({
        mode: 'NEW',
        folderId: FOLDER_ID,
        topic: 'Travel',
        limit: '200',
        newLimit: '0',
        ignoreDailyLimits: 'true',
      }),
    ).toEqual({
      mode: 'NEW',
      folderId: FOLDER_ID,
      topic: 'Travel',
      limit: 200,
      newLimit: 0,
      ignoreDailyLimits: true,
    });
    expect(
      await parse({ mode: 'NEW', ignoreDailyLimits: 'false' }),
    ).toMatchObject({ ignoreDailyLimits: false });
  });

  it.each([
    ['mode', {}],
    ['mode', { mode: 'ALL' }],
    ['folderId', { topic: 'Travel' }],
    ['folderId', { folderId: 'x' }],
    ['limit', { limit: '0' }],
    ['limit', { limit: '201' }],
    ['newLimit', { newLimit: '101' }],
    ['newLimit', { newLimit: '1.5' }],
    ['ignoreDailyLimits', { ignoreDailyLimits: 'yes' }],
  ])('should refuse a bad %s', async (field, change) => {
    const query: Record<string, string> =
      field === 'mode' ? change : { mode: 'LEARN', ...change };
    const error = await parse(query).catch((reason: unknown) => reason);

    if (!(error instanceof AppException)) throw new Error('Not refused');
    expect(error.errors?.map((item) => item.field)).toContain(field);
  });
});
