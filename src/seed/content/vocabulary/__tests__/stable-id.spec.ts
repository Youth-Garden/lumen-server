import { folderSeedId, topicSeedId } from '../stable-id';

describe('seed ids', () => {
  it('should never change when the data set does', () => {
    expect(folderSeedId('ngsl')).toBe('b417e9d4-3629-5b04-95d8-66670d736dbf');
    expect(topicSeedId('ngsl', 'food')).toBe(
      '48cae779-6da7-5eaa-9d55-2a204fa64ab1',
    );
  });
});
