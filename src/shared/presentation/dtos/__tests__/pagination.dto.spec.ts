import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AdminPaginationDto, PaginationDto } from '../pagination.dto';

describe.each([
  ['PaginationDto', PaginationDto, 500],
  ['AdminPaginationDto', AdminPaginationDto, 100],
])('%s', (_name, Dto, maximum) => {
  const isValid = (query: object) =>
    validateSync(plainToInstance(Dto, query)).length === 0;

  it('should use page 1 and 20 items by default', () => {
    expect(plainToInstance(Dto, {})).toEqual({ page: 1, limit: 20 });
    expect(isValid({})).toBe(true);
  });

  it('should accept limits from 1 to the maximum', () => {
    expect(isValid({ limit: '1' })).toBe(true);
    expect(isValid({ limit: `${maximum}` })).toBe(true);
  });

  it.each(['-1', '0', '1.5', 'x', '', `${maximum + 1}`])(
    'should refuse the limit "%s"',
    (limit) => {
      expect(isValid({ limit })).toBe(false);
    },
  );

  it.each(['-1', '0', '1.5', 'x'])('should refuse the page "%s"', (page) => {
    expect(isValid({ page })).toBe(false);
  });
});
