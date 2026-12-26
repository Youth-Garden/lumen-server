import { createValidationPipe } from '../../../../../shared/presentation/pipes/validation.pipe';
import { UpdateProfileDto } from '../update-profile.dto';

describe('UpdateProfileDto', () => {
  const validate = (body: Record<string, unknown>): Promise<unknown> =>
    createValidationPipe().transform(body, {
      type: 'body',
      metatype: UpdateProfileDto,
    });

  it.each([
    [{}],
    [{ fullName: 'An' }],
    [{ fullName: 'x'.repeat(100) }],
    [{ avatarUrl: null, phone: null }],
    [{ avatarUrl: 'https://cdn.example.com/a.png' }],
    [{ phone: '+84901234567' }],
    [{ phone: '12345678' }],
  ])('should accept %j', async (body) => {
    await expect(validate(body)).resolves.toMatchObject(body);
  });

  it('should trim full name and phone when they have surrounding spaces', async () => {
    await expect(
      validate({ fullName: '  Nguyễn An ', phone: ' 0901234567 ' }),
    ).resolves.toMatchObject({ fullName: 'Nguyễn An', phone: '0901234567' });
  });

  it.each([
    ['fullName', ''],
    ['fullName', '   '],
    ['fullName', 'x'.repeat(101)],
    ['fullName', null],
    ['fullName', 12],
    ['avatarUrl', ''],
    ['avatarUrl', 'ftp://example.com/a.png'],
    ['avatarUrl', 'example.com/a.png'],
    ['avatarUrl', 'javascript:alert(1)'],
    ['avatarUrl', `https://example.com/${'a'.repeat(2048)}`],
    ['phone', ''],
    ['phone', '1234567'],
    ['phone', '1234567890123456'],
    ['phone', '090 123 4567'],
    ['phone', '84+901234567'],
    ['phone', 901234567],
  ])('should reject %s when value is %j', async (field, value) => {
    await expect(validate({ [field]: value })).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      httpStatus: 400,
      errors: [expect.objectContaining({ field })],
    });
  });
});
