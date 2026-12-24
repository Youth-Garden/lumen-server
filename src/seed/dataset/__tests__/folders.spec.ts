import { DatasetWord, WordListId } from '../dataset.types';
import { buildFolders } from '../folders';

function createWords(topicId: string, count: number): DatasetWord[] {
  return Array.from({ length: count }, (_, i) => ({
    term: `${topicId}${String(i).padStart(3, '0')}`,
    frequencyRank: null,
    cefrLevel: null,
    phoneticUs: null,
    phoneticUk: null,
    imageUrl: null,
    sources: {},
    topicId,
    lists: { [WordListId.NGSL]: i },
    senses: [],
  }));
}

describe('buildFolders', () => {
  it('should move a topic with fewer than 10 words into common words', () => {
    const [folder] = buildFolders([
      ...createWords('food', 10),
      ...createWords('law', 9),
    ]);

    expect(folder.topics.map((t) => [t.id, t.terms.length])).toEqual([
      ['food', 10],
      ['common', 9],
    ]);
  });

  it('should split a topic with more than 100 words by rank', () => {
    const [folder] = buildFolders(createWords('food', 150));

    expect(folder.topics.map((t) => [t.name.vi, t.terms.length])).toEqual([
      ['Đồ ăn & Thức uống 1', 75],
      ['Đồ ăn & Thức uống 2', 75],
    ]);
    expect(folder.topics[0].terms[0]).toBe('food000');
    expect(folder.topics.map((t) => t.id)).toEqual(['food', 'food-2']);
  });
});
