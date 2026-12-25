import { TranslationStatus } from '../../shared/constants/enums';
import { PartOfSpeech } from '../../contexts/vocabulary/domain/types/part-of-speech';
import { DatasetExample, DatasetSense, DatasetWord } from './dataset.types';
import {
  countSyllables,
  isPrefixedVerb,
  MARK_INSIDE_SYLLABLE,
} from './pronunciation';
import {
  containsForm,
  MAX_EXAMPLE_WORDS,
  MIN_EXAMPLE_WORDS,
  tokenize,
} from './sentences';

const MAX_MEANING_LENGTH = 60;
const MAX_SENSES = 3;
const MAX_TERM_LENGTH = 100;
const NUMBER_WORDS = new Set(
  (
    'one two three four five six seven eight nine ten eleven twelve thirteen ' +
    'fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty ' +
    'fifty sixty seventy eighty ninety hundred thousand million'
  ).split(' '),
);
const R_COLORED_BEFORE_VOWEL = /ɚ[ˈˌ]?[aeiouæɑɒɔəɜɝɚɪʊʌ]/;
const STRESSED_SHORT_PREFIX = /ˌ[^aeiouæɑɒɔəɜɝɚɪʊʌˈˌ]*ɪ[^aeiouæɑɒɔəɜɝɚɪʊʌˈˌ]*ˈ/;
export const EXAMPLES_PER_WORD = 2;

export function findWordProblems(
  word: DatasetWord,
  forms: Set<string>,
): string[] {
  return [
    ...findTermProblems(word.term),
    ...findIpaProblems(word),
    ...findSourceProblems(word),
    ...findSenseProblems(word),
    ...findExampleProblems(word, forms),
  ].map((problem) => `${word.term}: ${problem}`);
}

function findTermProblems(term: string): string[] {
  const isClean = term === term.trim().replace(/\s+/g, ' ');
  return isClean && term.length >= 1 && term.length <= MAX_TERM_LENGTH
    ? []
    : ['has extra spaces or a bad length'];
}

function findIpaProblems(word: DatasetWord): string[] {
  const [first, ...others] = word.senses;
  const problems = first?.pronunciation
    ? ['the first sense has its own pronunciation']
    : [];
  if (
    first?.partOfSpeech === PartOfSpeech.VERB &&
    isPrefixedVerb(word.term) &&
    [word.phoneticUs, word.phoneticUk].some((ipa) => ipa?.startsWith('/ˈ'))
  ) {
    problems.push('verb is stressed on its prefix');
  }
  const own = others.flatMap((sense) => sense.pronunciation ?? []);
  if (
    own.some(
      ({ phoneticUs, phoneticUk }) =>
        phoneticUs === word.phoneticUs && phoneticUk === word.phoneticUk,
    )
  ) {
    problems.push('a sense repeats the pronunciation of the word');
  }
  return [
    ...problems,
    ...[word, ...own].flatMap(({ phoneticUs, phoneticUk }) => [
      ...checkIpa(phoneticUs),
      ...checkIpa(phoneticUk),
    ]),
  ];
}

function checkIpa(ipa: string | null): string[] {
  if (ipa === null) return [];
  const problems: string[] = [];
  if (R_COLORED_BEFORE_VOWEL.test(ipa)) {
    problems.push(`/ɚ/ before a vowel ${ipa}`);
  }
  if (STRESSED_SHORT_PREFIX.test(ipa)) {
    problems.push(`second stress on a short prefix ${ipa}`);
  }
  if (!/^\/[^/]+\/$/.test(ipa)) problems.push(`malformed IPA ${ipa}`);
  for (const spoken of ipa.slice(1, -1).split(' ')) {
    const syllables = countSyllables(spoken);
    if (syllables === 1 && /[ˈˌ]/.test(spoken)) {
      problems.push(`stress mark on one syllable ${ipa}`);
    }
    if (syllables > 1 && (spoken.match(/ˈ/g) ?? []).length !== 1) {
      problems.push(`needs one primary stress ${ipa}`);
    }
    if (MARK_INSIDE_SYLLABLE.test(spoken)) {
      problems.push(`stress mark after the onset ${ipa}`);
    }
  }
  return problems;
}

function findSourceProblems(word: DatasetWord): string[] {
  return (['cefrLevel', 'phoneticUs', 'phoneticUk'] as const).flatMap(
    (field) =>
      (word[field] === null) === (word.sources[field] === undefined)
        ? []
        : [`${field} and its source do not match`],
  );
}

function findSenseProblems(word: DatasetWord): string[] {
  const problems: string[] = [];
  if (word.senses.length < 1 || word.senses.length > MAX_SENSES) {
    problems.push(`${word.senses.length} senses`);
  }
  if (
    new Set(word.senses.map((sense) => sense.ref)).size < word.senses.length
  ) {
    problems.push('repeated sense');
  }
  const [first] = word.senses;
  if (
    NUMBER_WORDS.has(word.term) &&
    first?.partOfSpeech !== PartOfSpeech.NUMERAL
  ) {
    problems.push('number is not a numeral');
  }
  const meanings = word.senses.map((sense) => {
    const [gloss] = sense.definition.vi.split(',');
    return `${sense.partOfSpeech}: ${gloss}`;
  });
  if (new Set(meanings).size < meanings.length) {
    problems.push('two senses start with the same meaning');
  }
  return [...problems, ...word.senses.flatMap((s) => checkSense(word.term, s))];
}

function checkSense(term: string, sense: DatasetSense): string[] {
  const { en, vi } = sense.definition;
  const problems: string[] = [];
  if (!en.trim()) problems.push(`${sense.ref} has no English definition`);
  if (!vi.trim()) problems.push(`${sense.ref} has no Vietnamese meaning`);
  if (vi.length > MAX_MEANING_LENGTH) problems.push(`long meaning "${vi}"`);
  if (/\p{L}-\p{L}/u.test(vi)) problems.push(`hyphenated spelling "${vi}"`);
  if (isSameText(vi, en) || isSameText(vi, term)) {
    problems.push(`meaning "${vi}" repeats the English`);
  }
  const relations = [...sense.synonyms, ...sense.antonyms];
  if (relations.some((related) => isSameText(related, term))) {
    problems.push(`${sense.ref} is related to itself`);
  }
  if (sense.synonyms.some((synonym) => sense.antonyms.includes(synonym))) {
    problems.push(`${sense.ref} has one word as synonym and antonym`);
  }
  return problems;
}

function findExampleProblems(word: DatasetWord, forms: Set<string>): string[] {
  const examples = word.senses.flatMap((sense) => sense.examples);
  const problems = examples.flatMap((example) => checkExample(example, forms));
  if (examples.length > EXAMPLES_PER_WORD) problems.push('too many examples');
  if (new Set(examples.map((item) => item.ref)).size < examples.length) {
    problems.push('repeated example');
  }
  return problems;
}

function checkExample(example: DatasetExample, forms: Set<string>): string[] {
  const { en, vi } = example.sentence;
  const problems: string[] = [];
  const length = tokenize(en).length;
  if (length < MIN_EXAMPLE_WORDS || length > MAX_EXAMPLE_WORDS) {
    problems.push(`${length} words in "${en}"`);
  }
  if (!containsForm(en, forms)) problems.push(`word is not in "${en}"`);
  if (!vi.trim() || isSameText(vi, en))
    problems.push(`no translation: "${en}"`);
  if (!example.attribution.author) problems.push(`no author: "${en}"`);
  const isSourced = example.translationStatus === TranslationStatus.SOURCED;
  if (isSourced !== Boolean(example.attribution.translationAuthor)) {
    problems.push(`translation status does not match its author: "${en}"`);
  }
  return problems;
}

function isSameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
