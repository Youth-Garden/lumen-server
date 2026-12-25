import { loadDataset } from '../../content/vocabulary/load-dataset';
import { audioFile, listAudio } from '../audio-list';

describe('listAudio', () => {
  const words = loadDataset().words;
  const items = listAudio(words);

  it('should give one file to each pronunciation when the whole set is read', () => {
    const spoken = words.flatMap((word) => [
      word,
      ...word.senses.map((sense) => sense.pronunciation),
    ]);
    const expected = new Set(
      spoken.flatMap((item) => [
        ...(item?.phoneticUs ? [audioFile(item.phoneticUs, 'us')] : []),
        ...(item?.phoneticUk ? [audioFile(item.phoneticUk, 'uk')] : []),
      ]),
    );
    expect(new Set(items.map((item) => item.file))).toEqual(expected);
    expect(items).toHaveLength(expected.size);
  });

  it('should share a file when two words sound the same', () => {
    const shared = items.find(
      (item) => item.accent === 'us' && item.terms.includes('sea'),
    );
    expect(shared?.terms).toContain('see');
  });

  it('should make separate files when a word is said in two ways', () => {
    const files = items.filter(
      (item) => item.accent === 'us' && item.terms.includes('object'),
    );
    expect(files.map((item) => item.phonemes).sort()).toEqual([
      'əbʤˈɛkt',
      'ˈɑbʤɛkt',
    ]);
  });
});
