import type { I18nString } from '../../../shared/domain/types/translation.type';
import { i18nText } from '../../../shared/utils';

export enum TokenStatus {
  CORRECT = 'CORRECT',
  WRONG = 'WRONG',
  MISSING = 'MISSING',
  EXTRA = 'EXTRA',
}

export interface ScoredToken {
  status: TokenStatus;
  expected: string | null;
  typed: string | null;
}

export interface ScoredText {
  score: number;
  tokens: ScoredToken[];
}

export interface DictationSentence {
  id: string;
  sequenceNumber: number;
  text: I18nString;
}

export interface ScoredSentence extends ScoredText {
  sentence: DictationSentence;
  userInput: string;
  isAnswered: boolean;
  isCorrect: boolean;
}

export interface ScoredLesson {
  score: number;
  correctCount: number;
  answeredCount: number;
  sentences: ScoredSentence[];
}

interface Word {
  /** The word as written, with the punctuation around it. */
  shown: string;
  compared: string;
}

const PERFECT_SCORE = 100;
// NFKC would turn this one into a space and a combining accent.
const SPACING_ACUTE = /\u00b4/g;
const APOSTROPHES = /['`\u2018\u2019\u02bc\u2032]/g;
const WORD = /['`\u2018\u2019\u02bc\u2032\p{L}\p{N}\p{M}]+/gu;

export function splitWords(text: string): Word[] {
  return text
    .replace(SPACING_ACUTE, "'")
    .normalize('NFKC')
    .split(/\s+/)
    .flatMap(splitChunk);
}

/** A hyphenated chunk gives several words, and each keeps its punctuation. */
function splitChunk(chunk: string): Word[] {
  const words = [...chunk.matchAll(WORD)]
    .map(({ 0: raw, index }) => ({
      index,
      compared: raw.replace(APOSTROPHES, '').toLowerCase(),
    }))
    .filter(({ compared }) => compared !== '');
  return words.map(({ compared }, position) => ({
    compared,
    shown: chunk.slice(
      position === 0 ? 0 : words[position].index,
      words[position + 1]?.index,
    ),
  }));
}

export function scoreText(original: string, typed: string): ScoredText {
  const expectedWords = splitWords(original);
  const typedWords = splitWords(typed);
  const matches = matchWords(expectedWords, typedWords);

  const tokens: ScoredToken[] = [];
  let [nextExpected, nextTyped] = [0, 0];
  const end = [expectedWords.length, typedWords.length] as const;
  for (const [expectedIndex, typedIndex] of [...matches, end]) {
    tokens.push(
      ...pairUnmatched(
        expectedWords.slice(nextExpected, expectedIndex),
        typedWords.slice(nextTyped, typedIndex),
      ),
    );
    if (expectedIndex < expectedWords.length) {
      tokens.push({
        status: TokenStatus.CORRECT,
        expected: expectedWords[expectedIndex].shown,
        typed: typedWords[typedIndex].shown,
      });
    }
    [nextExpected, nextTyped] = [expectedIndex + 1, typedIndex + 1];
  }

  const longest = Math.max(expectedWords.length, typedWords.length);
  return {
    score:
      longest === 0
        ? 0
        : Math.floor((PERFECT_SCORE * matches.length) / longest),
    tokens,
  };
}

/** Longest common subsequence that takes the earliest words of the original. */
function matchWords(expected: Word[], typed: Word[]): [number, number][] {
  const lengths = Array.from({ length: expected.length + 1 }, () =>
    new Array<number>(typed.length + 1).fill(0),
  );
  for (let i = expected.length - 1; i >= 0; i--) {
    for (let j = typed.length - 1; j >= 0; j--) {
      lengths[i][j] =
        expected[i].compared === typed[j].compared
          ? lengths[i + 1][j + 1] + 1
          : Math.max(lengths[i + 1][j], lengths[i][j + 1]);
    }
  }

  const matches: [number, number][] = [];
  let [i, j] = [0, 0];
  while (i < expected.length && j < typed.length) {
    if (expected[i].compared === typed[j].compared) matches.push([i++, j++]);
    else if (lengths[i][j + 1] === lengths[i][j]) j++;
    else i++;
  }
  return matches;
}

function pairUnmatched(expected: Word[], typed: Word[]): ScoredToken[] {
  return Array.from(
    { length: Math.max(expected.length, typed.length) },
    (_, index) => {
      const expectedWord = expected[index]?.shown ?? null;
      const typedWord = typed[index]?.shown ?? null;
      let status = TokenStatus.WRONG;
      if (typedWord === null) status = TokenStatus.MISSING;
      else if (expectedWord === null) status = TokenStatus.EXTRA;
      return { status, expected: expectedWord, typed: typedWord };
    },
  );
}

export function isBlankAnswer(typed: string): boolean {
  return splitWords(typed).length === 0;
}

/** Sentences without an answer count as empty. */
export function scoreLesson(
  sentences: DictationSentence[],
  answers: ReadonlyMap<string, string>,
): ScoredLesson {
  const scored = sentences.map((sentence) => {
    const userInput = answers.get(sentence.id) ?? '';
    const { score, tokens } = scoreText(i18nText(sentence.text), userInput);
    return {
      sentence,
      userInput,
      score,
      tokens,
      isAnswered: !isBlankAnswer(userInput),
      isCorrect: score === PERFECT_SCORE,
    };
  });
  const total = scored.reduce((sum, { score }) => sum + score, 0);
  return {
    score: scored.length === 0 ? 0 : Math.floor(total / scored.length),
    correctCount: scored.filter(({ isCorrect }) => isCorrect).length,
    answeredCount: scored.filter(({ isAnswered }) => isAnswered).length,
    sentences: scored,
  };
}
