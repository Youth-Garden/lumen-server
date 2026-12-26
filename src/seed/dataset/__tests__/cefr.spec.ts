import { findCefrLevel, parseCefrProfile } from '../cefr';
import { PartOfSpeech } from '../../../contexts/vocabulary/domain/types/part-of-speech';

const profile = parseCefrProfile(
  'headword,pos,CEFR\nbook,noun,A1\nbook,verb,B1\ncolor/colour,noun,A1\nbe,be-verb,A1\n',
);

describe('findCefrLevel', () => {
  it('should match the level to the main part of speech', () => {
    expect(findCefrLevel(profile, 'book', [PartOfSpeech.VERB])).toBe('B1');
    expect(findCefrLevel(profile, 'Book', [PartOfSpeech.NOUN])).toBe('A1');
  });

  it('should find every spelling in a shared entry', () => {
    expect(findCefrLevel(profile, 'colour', [PartOfSpeech.NOUN])).toBe('A1');
  });

  it('should treat auxiliaries as verbs', () => {
    expect(findCefrLevel(profile, 'be', [PartOfSpeech.VERB])).toBe('A1');
  });

  it('should return null when the word is not in the profile', () => {
    expect(findCefrLevel(profile, 'zebra', [PartOfSpeech.NOUN])).toBeNull();
  });

  it('should throw when a level is unknown', () => {
    expect(() => parseCefrProfile('headword,pos,CEFR\nx,noun,D1\n')).toThrow(
      'Unknown CEFR level',
    );
  });
});
