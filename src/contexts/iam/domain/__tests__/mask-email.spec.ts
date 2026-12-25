import { maskEmail } from '../mask-email';

describe('maskEmail', () => {
  it.each([
    ['hoa.nguyen@gmail.com', 'h***@gmail.com'],
    ['a@example.com', 'a***@example.com'],
    ['"a@b"@example.com', '"***@example.com'],
  ])('should hide the name of %s', (email, masked) => {
    expect(maskEmail(email)).toBe(masked);
  });
});
