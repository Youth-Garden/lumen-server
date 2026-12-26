import type { Accent } from '../dataset/pronunciation';

const SHARED_VOWELS: Record<string, string> = {
  eɪ: 'A',
  aɪ: 'I',
  aʊ: 'W',
  ɔɪ: 'Y',
  e: 'ɛ',
  ɪ: 'ɪ',
  i: 'i',
  ʊ: 'ʊ',
  u: 'u',
  ʌ: 'ʌ',
  ə: 'ə',
};

// Kokoro was trained on its own alphabet, which differs between the accents.
const VOWELS: Record<Accent, Record<string, string>> = {
  us: {
    ...SHARED_VOWELS,
    oʊ: 'O',
    ɝː: 'ɜɹ',
    ɝ: 'ɜɹ',
    ɚ: 'əɹ',
    iː: 'i',
    uː: 'u',
    ɑː: 'ɑ',
    ɔː: 'ɔ',
    ɔ: 'ɔ',
    æ: 'æ',
  },
  uk: {
    ...SHARED_VOWELS,
    əʊ: 'Q',
    eə: 'ɛː',
    ɪə: 'ɪə',
    ʊə: 'ʊə',
    iː: 'iː',
    uː: 'uː',
    ɑː: 'ɑː',
    ɔː: 'ɔː',
    ɜː: 'ɜː',
    ɒ: 'ɒ',
    æ: 'a',
  },
};

const CONSONANTS: Record<string, string> = {
  tʃ: 'ʧ',
  dʒ: 'ʤ',
  r: 'ɹ',
  ...Object.fromEntries([...'pbtdkɡfvθðszʃʒhmnŋljw'].map((c) => [c, c])),
};

interface Sound {
  text: string;
  vowel: boolean;
}

export function toKokoroPhonemes(ipa: string, accent: Accent): string {
  return ipa
    .normalize('NFC')
    .replaceAll('/', '')
    .split(' ')
    .map((word) => renderWord(word, accent))
    .join(' ');
}

function renderWord(ipa: string, accent: Accent): string {
  const stressed = ipa.includes('ˈ') ? ipa : `ˈ${ipa}`;
  const phonemes = placeStressOnVowels(readSounds(stressed, accent))
    .replaceAll('ɹɹ', 'ɹ')
    // A word with only a weak vowel, such as "the", has no stress.
    .replace(/^([^ˈˌ]*)ˈ(ə[^ˈˌ]*)$/u, (match, onset: string, rest: string) =>
      ipa.includes('ˈ') ? match : onset + rest,
    )
    .replace(/əl(?![AIOQWYaæɑɒɔəɛɜiɪuʊʌˈˌ])/gu, 'ᵊl')
    .replace(/(?<=[td])ən(?![AIOQWYaæɑɒɔəɛɜiɪuʊʌˈˌ])/gu, 'ᵊn');
  return accent === 'us' ? flapT(phonemes) : phonemes;
}

function readSounds(ipa: string, accent: Accent): Sound[] {
  const vowels = VOWELS[accent];
  const sounds: Sound[] = [];
  let rest = ipa;
  while (rest) {
    const symbol = [2, 1]
      .map((length) => rest.slice(0, length))
      .find((part) => part in vowels || part in CONSONANTS || isStress(part));
    if (!symbol) {
      throw new Error(`${ipa}: no Kokoro phoneme for "${rest}" (${accent})`);
    }
    sounds.push({
      text: vowels[symbol] ?? CONSONANTS[symbol] ?? symbol,
      vowel: symbol in vowels,
    });
    rest = rest.slice(symbol.length);
  }
  return sounds;
}

// IPA marks stress before the syllable, Kokoro right before its vowel.
function placeStressOnVowels(sounds: Sound[]): string {
  let pending = '';
  let phonemes = '';
  for (const { text, vowel } of sounds) {
    if (isStress(text)) {
      pending = text;
    } else if (vowel) {
      phonemes += pending + text;
      pending = '';
    } else {
      phonemes += text;
    }
  }
  return phonemes;
}

// Kokoro writes the soft American t of "water" as T.
function flapT(phonemes: string): string {
  return phonemes.replace(/(?<=[AIOWYæɑɔəɛɜiɪuʊʌ]ɹ?)t(?=[əiɪO]|ᵊl)/gu, 'T');
}

function isStress(symbol: string): boolean {
  return symbol === 'ˈ' || symbol === 'ˌ';
}
