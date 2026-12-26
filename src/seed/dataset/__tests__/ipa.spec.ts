import { arpabetToIpa, britfoneToIpa, markCompound } from '../ipa';
import { normalizeWiktionaryIpa } from '../wiktionary';

describe('arpabetToIpa', () => {
  it.each([
    ['ER0 AW1 N D', '/əˈraʊnd/'],
    ['EH1 V ER0 IY0', '/ˈevəri/'],
    ['T IY1 CH ER0', '/ˈtiːtʃɚ/'],
  ])('should split /ɚ/ only when a vowel follows: %s', (arpabet, ipa) => {
    expect(arpabetToIpa(arpabet)).toBe(ipa);
  });

  it.each([
    ['IH2 N V AY1 T', '/ɪnˈvaɪt/'],
    ['R IY2 P L EY1 S', '/riːˈpleɪs/'],
    ['M AY2 S EH1 L F', '/ˌmaɪˈself/'],
    ['AH2 N HH AE1 P IY0', '/ˌʌnˈhæpi/'],
  ])(
    'should drop a second stress when it is on a short prefix: %s',
    (arpabet, ipa) => {
      expect(arpabetToIpa(arpabet)).toBe(ipa);
    },
  );

  it('should leave a final "-ty" unstressed when the dictionary stresses it', () => {
    expect(arpabetToIpa('L IH1 B ER0 T IY2')).toBe('/ˈlɪbɚti/');
  });

  it('should write a strong vowel when "up-" comes before the stress', () => {
    expect(arpabetToIpa('AH0 P D EY1 T')).toBe('/ʌpˈdeɪt/');
    expect(arpabetToIpa('AH0 P IY1 L')).toBe('/əˈpiːl/');
  });
});

describe('britfoneToIpa', () => {
  it('should keep "t" in the first syllable when "light-" is a prefix', () => {
    expect(britfoneToIpa('l ˈaɪ t w ˌeɪ t')).toBe('/ˈlaɪtˌweɪt/');
  });
});

describe('normalizeWiktionaryIpa', () => {
  it.each([
    ['/ɪˈmidi.ɪt/', '/ɪˈmiːdiɪt/'],
    ['/riˈvju/', '/riˈvjuː/'],
    ['/hiː/', '/hiː/'],
    ['/ʌndɚˈɛstɪmeɪt/', '/ʌndəˈrestɪmeɪt/'],
    ['/ˈkɑŋɡɹuənt/', '/ˈkɑːŋɡruənt/'],
  ])('should add missing length marks when reading %s', (raw, ipa) => {
    expect(normalizeWiktionaryIpa(raw)).toBe(ipa);
  });

  it('should use the symbols of learner dictionaries when an entry has older ones', () => {
    expect(normalizeWiktionaryIpa('/ɪnˈsəːdʒənt/')).toBe('/ɪnˈsɜːdʒənt/');
    expect(normalizeWiktionaryIpa('/kaˈʃɪə/')).toBe('/kæˈʃɪə/');
  });
});

describe('markCompound', () => {
  it.each([
    ['bedroom', '/ˈbeˌdruːm/', '/ˈbedˌruːm/'],
    ['walkway', '/ˈwɔːˌkweɪ/', '/ˈwɔːkˌweɪ/'],
    ['decline', '/dɪˈklaɪn/', '/dɪˈklaɪn/'],
    ['railway', '/ˈreɪlˌweɪ/', '/ˈreɪlˌweɪ/'],
  ])(
    'should start the second part at its own sound when "%s" is a compound',
    (term, ipa, marked) => {
      expect(markCompound(term, ipa)).toBe(marked);
    },
  );
});
