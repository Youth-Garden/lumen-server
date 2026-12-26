import { PartOfSpeech } from '../../../contexts/vocabulary/domain/types/part-of-speech';
import { arpabetToIpa, britfoneToIpa } from '../ipa';
import {
  countSyllables,
  MARK_INSIDE_SYLLABLE,
  parseBritfone,
  parseCmudict,
  pronounceUk,
  pronounceUs,
  selectVariant,
} from '../pronunciation';

describe('arpabetToIpa', () => {
  it.each([
    ['W AO1 T ER0', '/ˈwɔːtɚ/'],
    ['AH0 B AW1 T', '/əˈbaʊt/'],
    ['IH0 K S T R IY1 M', '/ɪkˈstriːm/'],
    ['K AE1 T', '/kæt/'],
  ])('should place stress before the stressed syllable in %s', (raw, ipa) => {
    expect(arpabetToIpa(raw)).toBe(ipa);
  });

  it('should throw when a symbol is unknown', () => {
    expect(() => arpabetToIpa('K QQ1 T')).toThrow('Unknown ARPABET token');
  });
});

describe('britfoneToIpa', () => {
  it('should use the same symbols as the American transcription', () => {
    expect(britfoneToIpa('ə g ˈɛ n s t')).toBe('/əˈɡenst/');
  });
});

describe('selectVariant', () => {
  it('should pick the early stress for a noun and the late stress for a verb', () => {
    const variants = ['/rəˈkɔːrd/', '/ˈrekɚd/'];

    expect(selectVariant(variants, PartOfSpeech.NOUN)).toBe('/ˈrekɚd/');
    expect(selectVariant(variants, PartOfSpeech.VERB)).toBe('/rəˈkɔːrd/');
  });

  it('should pick the full "-ate" ending only for a verb', () => {
    const variants = ['/ˈsepəˌreɪt/', '/ˈseprət/'];

    expect(selectVariant(variants, PartOfSpeech.ADJECTIVE)).toBe('/ˈseprət/');
    expect(selectVariant(variants, PartOfSpeech.VERB)).toBe('/ˈsepəˌreɪt/');
  });

  it('should skip variants with two primary stresses', () => {
    const variants = ['/ˈaʊtˈsaɪd/', '/ˌaʊtˈsaɪd/'];

    expect(selectVariant(variants, PartOfSpeech.ADVERB)).toBe('/ˌaʊtˈsaɪd/');
  });

  it('should return null when no variant marks the stress', () => {
    expect(selectVariant(['/ɪnfrəns/'], PartOfSpeech.NOUN)).toBeNull();
  });
});

describe('pronounceUs and pronounceUk', () => {
  const cmudict = parseCmudict(
    'cafe K AH0 F EY1 # french\nice AY1 S\ncream K R IY1 M\nlead L EH1 D\nlead(2) L IY1 D\n',
  );

  it('should look up accented and two-word terms', () => {
    const { NOUN } = PartOfSpeech;

    expect(pronounceUs(cmudict, 'café', NOUN, undefined)).toBe('/kəˈfeɪ/');
    expect(pronounceUs(cmudict, 'ice cream', NOUN, undefined)).toBe(
      '/aɪs kriːm/',
    );
  });

  it('should use the chosen variant when there is an override', () => {
    expect(pronounceUs(cmudict, 'lead', PartOfSpeech.VERB, 1)).toBe('/liːd/');
  });

  it('should return null when the British dictionary has no entry', () => {
    const britfone = parseBritfone('water, w ˈɔː t ə\n');

    expect(
      pronounceUk(britfone, 'cream', PartOfSpeech.NOUN, undefined),
    ).toBeNull();
  });
});

describe('countSyllables', () => {
  it.each([
    ['/ˈpaʊə/', 2],
    ['/ˈsaɪəns/', 2],
    ['/hɪə/', 1],
    ['/ˌjuːnəˈvɝːsəti/', 5],
  ])('should count the syllables of %s', (ipa, count) => {
    expect(countSyllables(ipa)).toBe(count);
  });
});

describe('MARK_INSIDE_SYLLABLE', () => {
  it('should allow a mark after a syllable that ends in "r"', () => {
    expect(MARK_INSIDE_SYLLABLE.test('/jʊrˈself/')).toBe(false);
    expect(MARK_INSIDE_SYLLABLE.test('/əbrˈɔːd/')).toBe(true);
  });
});
