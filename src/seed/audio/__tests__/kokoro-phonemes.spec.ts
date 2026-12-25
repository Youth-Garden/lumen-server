import type { Accent } from '../../dataset/pronunciation';
import { toKokoroPhonemes } from '../kokoro-phonemes';

describe('toKokoroPhonemes', () => {
  it.each<[string, Accent, string]>([
    ['/kəmˈpjuːtɚ/', 'us', 'kəmpjˈuTəɹ'],
    ['/kəmˈpjuːtə/', 'uk', 'kəmpjˈuːtə'],
    ['/təˈmɒˌrəʊ/', 'uk', 'təmˈɒɹˌQ'],
    ['/ˈtʃeəmən/', 'uk', 'ʧˈɛːmən'],
  ])(
    'should put the stress before the vowel when it reads %s (%s)',
    (ipa, accent, phonemes) => {
      expect(toKokoroPhonemes(ipa, accent)).toBe(phonemes);
    },
  );

  it.each([
    ['/bɝːd/', 'bˈɜɹd'],
    ['/ðə/', 'ðə'],
  ])(
    'should stress a word without a mark only when its vowel is strong: %s',
    (ipa, phonemes) => {
      expect(toKokoroPhonemes(ipa, 'us')).toBe(phonemes);
    },
  );

  it('should tell noun and verb apart when only the stress differs', () => {
    expect(toKokoroPhonemes('/ˈɪmˌpɔːrt/', 'us')).toBe('ˈɪmpˌɔɹt');
    expect(toKokoroPhonemes('/ɪmˈpɔːrt/', 'us')).toBe('ɪmpˈɔɹt');
  });

  it('should keep a clear t when the American t starts a stressed syllable', () => {
    expect(toKokoroPhonemes('/əˈtæk/', 'us')).toBe('ətˈæk');
    expect(toKokoroPhonemes('/ˈbʌtən/', 'us')).toBe('bˈʌtᵊn');
    expect(toKokoroPhonemes('/ˈlɪtəl/', 'us')).toBe('lˈɪTᵊl');
  });

  it('should fail when a symbol has no Kokoro phoneme', () => {
    expect(() => toKokoroPhonemes('/xa/', 'us')).toThrow('no Kokoro');
  });
});
