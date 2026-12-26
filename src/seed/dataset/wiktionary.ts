import { PartOfSpeech } from '../../contexts/vocabulary/domain/types/part-of-speech';
import { splitRColoredVowels } from './ipa';
import { termKey } from './ngsl';

export interface WiktionaryEntry {
  term: string;
  pos: string;
  vi: string[];
  us: string[];
  uk: string[];
  forms: string[];
}

interface RawTranslation {
  lang_code?: string;
  code?: string;
  word?: string;
}

export interface RawEntry {
  word: string;
  pos: string;
  translations?: RawTranslation[];
  senses?: { translations?: RawTranslation[] }[];
  forms?: { form: string; tags?: string[] }[];
  sounds?: { ipa?: string; tags?: string[] }[];
}

const WIKTIONARY_POS: Partial<Record<PartOfSpeech, string[]>> = {
  [PartOfSpeech.NOUN]: ['noun'],
  [PartOfSpeech.VERB]: ['verb'],
  [PartOfSpeech.ADJECTIVE]: ['adj'],
  [PartOfSpeech.ADVERB]: ['adv'],
  [PartOfSpeech.PREPOSITION]: ['prep'],
  [PartOfSpeech.CONJUNCTION]: ['conj'],
  [PartOfSpeech.PRONOUN]: ['pron'],
  [PartOfSpeech.DETERMINER]: ['det', 'article'],
  [PartOfSpeech.INTERJECTION]: ['intj'],
  [PartOfSpeech.NUMERAL]: ['num'],
};

const IGNORED_FORM_TAGS =
  /obsolete|archaic|dialectal|table|inflection|romanization|alternative|nonstandard|misspelling/;
const UK_TAGS = /Received-Pronunciation|^UK$|British/;
const US_TAGS = /General-American|^US$/;

export function reduceEntry(raw: RawEntry): WiktionaryEntry {
  const translations = [
    ...(raw.translations ?? []),
    ...(raw.senses ?? []).flatMap((sense) => sense.translations ?? []),
  ];
  return {
    term: raw.word,
    pos: raw.pos,
    vi: unique(
      translations
        .filter((item) => (item.lang_code ?? item.code) === 'vi')
        .flatMap((item) => item.word ?? []),
    ),
    us: transcriptions(raw, US_TAGS),
    uk: transcriptions(raw, UK_TAGS),
    forms: unique(
      (raw.forms ?? [])
        .filter(
          (item) =>
            /^[\p{L}' -]+$/u.test(item.form) &&
            !(item.tags ?? []).some((tag) => IGNORED_FORM_TAGS.test(tag)),
        )
        .map((item) => item.form),
    ),
  };
}

function transcriptions(raw: RawEntry, tags: RegExp): string[] {
  return unique(
    (raw.sounds ?? [])
      .filter((sound) => (sound.tags ?? []).some((tag) => tags.test(tag)))
      .flatMap((sound) => sound.ipa ?? [])
      .filter((ipa) => /^\/[^/]+\/$/.test(ipa)),
  );
}

// Syllable dots, ties and the non-syllabic mark.
const NON_SEGMENTAL_MARKS = /\.|\u035c|\u0361|\u203f|\u032f/g;

// Many entries write "i" and "u" without the length mark, which is right only
// in an unstressed syllable.
const SHORT_CLOSE_VOWEL =
  /([ˈˌ][^aeiouæɑɒɔəɜɝɚɪʊʌ]*|^\/[^aeiouæɑɒɔəɜɝɚɪʊʌ]*(?=.[^aeiouæɑɒɔəɜɝɚɪʊʌ]*\/$))([iu])(?![ːə])/g;

// Rewrites a Wiktionary transcription in the symbols used for the other sources.
export function normalizeWiktionaryIpa(ipa: string): string {
  const symbols = ipa
    .normalize('NFC')
    .replace(NON_SEGMENTAL_MARKS, '')
    .replace(/ᵻ/g, 'ɪ')
    .replace(/ɹ/g, 'r')
    .replace(/\((r|ː)\)/g, '')
    .replace(/[()]/g, '')
    .replace(/ɛə|ɛː/g, 'eə')
    .replace(/ɛ/g, 'e')
    .replace(/ɐ/g, 'ʌ')
    .replace(/g/g, 'ɡ')
    .replace(/ɫ/g, 'l')
    .replace(/([lnm])\u0329/g, 'ə$1')
    .replace(/əː/g, 'ɜː')
    .replace(/a(?![ɪʊ])/g, 'æ')
    .replace(/([ɑɔɜɝ])(?![ːɪ])/g, '$1ː')
    .replace(SHORT_CLOSE_VOWEL, '$1$2ː');
  return splitRColoredVowels(symbols);
}

export function hasPartOfSpeech(
  entry: WiktionaryEntry,
  partOfSpeech: PartOfSpeech,
): boolean {
  return (WIKTIONARY_POS[partOfSpeech] ?? []).includes(entry.pos);
}

export function groupByTerm(
  entries: WiktionaryEntry[],
): Map<string, WiktionaryEntry[]> {
  const groups = new Map<string, WiktionaryEntry[]>();
  for (const entry of entries) {
    const key = termKey(entry.term);
    groups.set(key, [...(groups.get(key) ?? []), entry]);
  }
  return groups;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}
