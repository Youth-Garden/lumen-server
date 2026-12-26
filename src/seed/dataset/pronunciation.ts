import { PartOfSpeech } from '../../contexts/vocabulary/domain/types/part-of-speech';
import { arpabetToIpa, britfoneToIpa, markCompound } from './ipa';

export type PronunciationDictionary = Map<string, string[]>;

export type Accent = 'us' | 'uk';

export const USE_WIKTIONARY = 'wiktionary';

// A number picks a dictionary variant. Null leaves the field blank because
// every source is wrong.
export type PronunciationOverride = number | typeof USE_WIKTIONARY | null;

type AccentOverrides = Partial<
  Record<Accent, Record<string, PronunciationOverride>>
>;

// "words" is keyed by term and "senses" by sense ref. "heteronyms" are the
// words whose sound changes with the part of speech; for other words with
// variants, the variants are free choices of the speaker.
export interface PronunciationOverrides {
  words: AccentOverrides;
  senses: AccentOverrides;
  heteronyms: string[];
}

export function parseCmudict(text: string): PronunciationDictionary {
  return parseDictionary(text, /^(\S+?)(?:\(\d+\))? ([^#]+)/);
}

export function parseBritfone(text: string): PronunciationDictionary {
  return parseDictionary(text, /^(.+?)(?:\(\d+\))?, (.+)$/);
}

function parseDictionary(
  text: string,
  pattern: RegExp,
): PronunciationDictionary {
  const dictionary: PronunciationDictionary = new Map();
  for (const line of text.split('\n')) {
    const match = pattern.exec(line.trim());
    if (!match) continue;
    const key = match[1].toLowerCase();
    dictionary.set(key, [...(dictionary.get(key) ?? []), match[2].trim()]);
  }
  return dictionary;
}

export function pronounceUs(
  dictionary: PronunciationDictionary,
  term: string,
  pos: PartOfSpeech,
  override: number | undefined,
): string | null {
  return pronounce(dictionary, term, arpabetToIpa, pos, override);
}

export function pronounceUk(
  dictionary: PronunciationDictionary,
  term: string,
  pos: PartOfSpeech,
  override: number | undefined,
): string | null {
  return pronounce(dictionary, term, britfoneToIpa, pos, override);
}

function pronounce(
  dictionary: PronunciationDictionary,
  term: string,
  toIpa: (raw: string) => string,
  pos: PartOfSpeech,
  override: number | undefined,
): string | null {
  const parts = lookupKeys(term).map((key) => dictionary.get(key));
  if (parts.some((variants) => !variants)) return null;
  const spoken = parts.map((variants) => {
    const candidates = (variants ?? []).map((variant) =>
      markCompound(term, toIpa(variant)),
    );
    if (override === undefined) {
      const ipa = selectVariant(candidates, pos);
      return ipa && pos === PartOfSpeech.VERB
        ? stressVerbAfterPrefix(term, ipa)
        : ipa;
    }
    if (!(override in candidates)) {
      throw new Error(`"${term}" has no pronunciation variant ${override}`);
    }
    return candidates[override];
  });
  if (spoken.some((ipa) => ipa === null)) return null;
  return `/${spoken.map((ipa) => ipa?.slice(1, -1)).join(' ')}/`;
}

function lookupKeys(term: string): string[] {
  return term.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').split(' ');
}

// These sounds close a syllable only as "r" after a vowel, so any other mark
// right after them is inside the syllable.
export const MARK_INSIDE_SYLLABLE = /(?:[hwj]|(?<![aeiouæɑɒɔəɜɪʊʌː])r)[ˈˌ]/;

const SYLLABLE_NUCLEUS = /aɪ|aʊ|eɪ|ɔɪ|oʊ|əʊ|ɪə|eə|ʊə|[aeiouæɑɒɔəɜɝɚɪʊʌ]ː?/g;

export function countSyllables(ipa: string): number {
  return (ipa.match(SYLLABLE_NUCLEUS) ?? []).length;
}

// Dictionaries list variants without a part of speech. Verbs stress a later
// syllable than the matching noun or adjective ("record"), and only verbs in
// "-ate" end in a full vowel ("separate").
export function selectVariant(
  variants: string[],
  pos: PartOfSpeech,
): string | null {
  // Entries with no or two primary stresses are dictionary errors.
  const stressed = variants.filter(
    (ipa) => ipa.split('ˈ').length === 2 || countSyllables(ipa) === 1,
  );
  if (stressed.length === 0) return null;
  const isVerb = pos === PartOfSpeech.VERB;
  const isNominal = pos === PartOfSpeech.NOUN || pos === PartOfSpeech.ADJECTIVE;
  if (!isVerb && !isNominal) return stressed[0];

  const positions = stressed.map((ipa) => stressedSyllable(ipa));
  const wanted = isVerb ? Math.max(...positions) : Math.min(...positions);
  const matching = stressed.filter((_, i) => positions[i] === wanted);
  const fullEnding = matching.filter((ipa) => ipa.endsWith('eɪt/'));
  if (fullEnding.length === 0 || fullEnding.length === matching.length) {
    return matching[0];
  }
  return isVerb
    ? fullEnding[0]
    : (matching.find((ipa) => !ipa.endsWith('eɪt/')) ?? null);
}

const PREFIXED_VERB = /^(?:over|under|out)/;
const FRONT_STRESSED_VERBS = new Set([
  'outfit',
  'outline',
  'outrage',
  'outsource',
]);

export function isPrefixedVerb(term: string): boolean {
  return PREFIXED_VERB.test(term) && !FRONT_STRESSED_VERBS.has(term);
}

// The dictionaries often list only the noun stress of verbs like "overcharge".
function stressVerbAfterPrefix(term: string, ipa: string): string {
  return isPrefixedVerb(term) ? ipa.replace(/^\/ˈ([^ˈˌ]+)ˌ/, '/ˌ$1ˈ') : ipa;
}

function stressedSyllable(ipa: string): number {
  const mark = ipa.indexOf('ˈ');
  return mark < 0 ? 0 : countSyllables(ipa.slice(0, mark));
}
