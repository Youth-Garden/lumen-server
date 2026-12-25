import { TranslationStatus } from '../../shared/constants/enums';
import {
  WordFieldSource,
  WordSources,
} from '../../contexts/vocabulary/domain/types/word-source.type';
import { CefrProfile, findCefrLevel } from './cefr';
import { PartOfSpeech } from '../../contexts/vocabulary/domain/types/part-of-speech';
import {
  DatasetExample,
  DatasetFolder,
  DatasetSense,
  DatasetWord,
  MissingData,
  SensePronunciation,
  WordListId,
} from './dataset.types';
import { buildFolders, WORD_LISTS } from './folders';
import { ImageKind, imageUrl } from './images';
import { NgslRow, termKey } from './ngsl';
import type { Oewn } from './oewn';
import {
  Accent,
  countSyllables,
  MARK_INSIDE_SYLLABLE,
  pronounceUk,
  pronounceUs,
  PronunciationDictionary,
  PronunciationOverride,
  PronunciationOverrides,
  USE_WIKTIONARY,
} from './pronunciation';
import { SOURCES } from './provenance';
import { EXAMPLES_PER_WORD, findWordProblems } from './quality';
import { buildSense, CuratedSense, findWordNetSense } from './senses';
import { inflect, TatoebaSnapshot } from './sentences';
import { COMMON_TOPIC, isTopicId, resolveTopicId } from './topics';
import {
  hasPartOfSpeech,
  normalizeWiktionaryIpa,
  WiktionaryEntry,
} from './wiktionary';

export interface CuratedExample {
  ref: string;
  sentenceId: string;
  translation: string;
}

export interface DatasetInputs {
  lists: Map<WordListId, NgslRow[]>;
  cefrJ: CefrProfile;
  octanove: CefrProfile;
  cmudict: PronunciationDictionary;
  britfone: PronunciationDictionary;
  oewn: Oewn;
  wiktionary: Map<string, WiktionaryEntry[]>;
  sentences: Map<string, TatoebaSnapshot>;
  senses: Map<string, CuratedSense[]>;
  examples: Map<string, CuratedExample[]>;
  topicOverrides: Map<string, string>;
  images: Map<string, string>;
  pronunciationOverrides: PronunciationOverrides;
}

export interface Dataset {
  words: DatasetWord[];
  folders: DatasetFolder[];
  missing: MissingData;
}

interface TargetWord {
  term: string;
  lists: DatasetWord['lists'];
}

export function buildDataset(inputs: DatasetInputs): Dataset {
  const targets = collectTargets(inputs.lists);
  const isKnown = (term: string) =>
    targets.has(termKey(term)) ||
    termKey(term)
      .split(/[ -]/)
      .every((part) => inputs.cmudict.has(part));
  const words = [...targets.values()].map((target) =>
    buildWord(target, inputs, isKnown),
  );
  const problems = [
    ...findOrphans(inputs, targets),
    ...findUnknownTopics(inputs.topicOverrides),
    ...words.flatMap((word) =>
      findWordProblems(word, wordForms(word.term, inputs)),
    ),
  ];
  if (problems.length > 0) {
    throw new Error(
      `${problems.length} quality problems:\n${problems.slice(0, 50).join('\n')}`,
    );
  }
  return { words, folders: buildFolders(words), missing: findMissing(words) };
}

export function wordForms(
  term: string,
  inputs: Pick<DatasetInputs, 'wiktionary'>,
): Set<string> {
  const entries = inputs.wiktionary.get(termKey(term)) ?? [];
  return new Set([...inflect(term), ...entries.flatMap((item) => item.forms)]);
}

function collectTargets(
  lists: DatasetInputs['lists'],
): Map<string, TargetWord> {
  const targets = new Map<string, TargetWord>();
  for (const { id } of WORD_LISTS) {
    for (const { term, rank } of lists.get(id) ?? []) {
      const target = targets.get(termKey(term)) ?? { term, lists: {} };
      target.lists[id] = rank;
      targets.set(termKey(term), target);
    }
  }
  return targets;
}

function buildWord(
  target: TargetWord,
  inputs: DatasetInputs,
  isKnown: (term: string) => boolean,
): DatasetWord {
  const { term, lists } = target;
  const key = termKey(term);
  const curated = inputs.senses.get(key);
  if (!curated) throw new Error(`"${term}" has no curated sense`);
  const entries = inputs.wiktionary.get(key) ?? [];
  const senses = curated.map((sense) =>
    buildSense(term, sense, inputs.oewn, entries, isKnown),
  );
  attachExamples(term, senses, inputs);

  const partsOfSpeech = senses.map((sense) => sense.partOfSpeech);
  const spoken = pronounceWord(term, partsOfSpeech[0], inputs);
  const { phoneticUs, phoneticUk } = spoken;
  const sources: WordSources = { ...spoken.sources };
  senses.slice(1).forEach((sense) => {
    sense.pronunciation = pronounceSense(term, sense, inputs, {
      ...spoken,
      partOfSpeech: partsOfSpeech[0],
    });
  });
  // A picture of a later sense would not fit the meaning learners see first.
  const slug = inputs.images.get(senses[0].ref);
  const cefrLevel = resolveCefr(term, partsOfSpeech, inputs, sources);
  if (senses.some((s) => s.synonyms.length > 0 || s.antonyms.length > 0)) {
    sources.relations = SOURCES.oewn;
  }
  return {
    term,
    frequencyRank: lists[WordListId.NGSL] ?? null,
    cefrLevel,
    phoneticUs,
    phoneticUk,
    imageUrl: slug ? imageUrl(ImageKind.WORD, slug) : null,
    sources,
    topicId: resolveTopic(term, curated, senses, inputs),
    lists,
    senses,
  };
}

function resolveCefr(
  term: string,
  partsOfSpeech: PartOfSpeech[],
  inputs: DatasetInputs,
  sources: WordSources,
): string | null {
  const cefrJ = findCefrLevel(inputs.cefrJ, term, partsOfSpeech);
  if (cefrJ) {
    sources.cefrLevel = SOURCES.cefrJ;
    return cefrJ;
  }
  const octanove = findCefrLevel(inputs.octanove, term, partsOfSpeech);
  if (octanove) sources.cefrLevel = SOURCES.octanove;
  return octanove;
}

const ACCENTS = {
  us: {
    dictionary: 'cmudict',
    source: SOURCES.cmudict,
    pronounce: pronounceUs,
  },
  uk: {
    dictionary: 'britfone',
    source: SOURCES.britfone,
    pronounce: pronounceUk,
  },
} as const;

function pronounceWord(
  term: string,
  pos: PartOfSpeech,
  inputs: DatasetInputs,
): SensePronunciation {
  const { words } = inputs.pronunciationOverrides;
  return combineAccents((accent) =>
    pronounceAccent(accent, term, pos, words[accent]?.[term], inputs),
  );
}

// Only senses that sound different from the word get their own pronunciation.
function pronounceSense(
  term: string,
  { ref, partOfSpeech }: DatasetSense,
  inputs: DatasetInputs,
  word: SensePronunciation & Pick<DatasetSense, 'partOfSpeech'>,
): SensePronunciation | null {
  const { senses, heteronyms } = inputs.pronunciationOverrides;
  const isListed = [senses.us, senses.uk].some((refs) => refs && ref in refs);
  const changesWithPos =
    heteronyms.includes(term) && partOfSpeech !== word.partOfSpeech;
  if (!isListed && !changesWithPos) return null;
  const own = combineAccents((accent) =>
    pronounceAccent(accent, term, partOfSpeech, senses[accent]?.[ref], inputs),
  );
  const isDifferent = (['phoneticUs', 'phoneticUk'] as const).some(
    (field) => own[field] !== null && own[field] !== word[field],
  );
  return isDifferent ? own : null;
}

// French vowels, as in one variant of "tranche".
const NASAL_VOWEL = /\u0303/;

type SpokenAccent = { ipa: string; source: WordFieldSource } | null;

function combineAccents(
  pronounceIn: (accent: Accent) => SpokenAccent,
): SensePronunciation {
  const [us, uk] = [pronounceIn('us'), pronounceIn('uk')];
  return {
    phoneticUs: us?.ipa ?? null,
    phoneticUk: uk?.ipa ?? null,
    sources: {
      ...(us && { phoneticUs: us.source }),
      ...(uk && { phoneticUk: uk.source }),
    },
  };
}

function pronounceAccent(
  accent: Accent,
  term: string,
  pos: PartOfSpeech,
  override: PronunciationOverride | undefined,
  inputs: DatasetInputs,
): SpokenAccent {
  if (override === null) return null;
  const { dictionary, source, pronounce } = ACCENTS[accent];
  if (override !== USE_WIKTIONARY) {
    const ipa = pronounce(inputs[dictionary], term, pos, override);
    if (ipa) return { ipa, source };
  }
  const entries = inputs.wiktionary.get(termKey(term)) ?? [];
  const ipa = pickWiktionaryIpa(entries, accent, pos);
  return ipa ? { ipa, source: SOURCES.wiktionary } : null;
}

function pickWiktionaryIpa(
  entries: WiktionaryEntry[],
  accent: Accent,
  pos: PartOfSpeech,
): string | null {
  const isSamePos = (entry: WiktionaryEntry) => hasPartOfSpeech(entry, pos);
  const candidates = [
    ...entries.filter(isSamePos),
    ...entries.filter((entry) => !isSamePos(entry)),
  ]
    .flatMap((entry) => entry[accent])
    .filter((ipa) => !NASAL_VOWEL.test(ipa.normalize('NFD')))
    .map(normalizeWiktionaryIpa);
  for (const ipa of candidates) {
    if (countSyllables(ipa) === 1) return ipa.replace(/[ˈˌ]/g, '');
    if (ipa.split('ˈ').length === 2 && !MARK_INSIDE_SYLLABLE.test(ipa)) {
      return ipa;
    }
  }
  return null;
}

function resolveTopic(
  term: string,
  curated: CuratedSense[],
  senses: DatasetSense[],
  inputs: DatasetInputs,
): string {
  const override = inputs.topicOverrides.get(termKey(term));
  if (override) return override;
  return (
    curated
      .map((sense, i) =>
        resolveTopicId(
          senses[i].partOfSpeech,
          findWordNetSense(term, sense, inputs.oewn)?.synsetId ?? null,
          inputs.oewn.synsets,
        ),
      )
      .find((id) => id !== COMMON_TOPIC.id) ?? COMMON_TOPIC.id
  );
}

function attachExamples(
  term: string,
  senses: DatasetSense[],
  inputs: DatasetInputs,
): void {
  for (const curated of inputs.examples.get(termKey(term)) ?? []) {
    const sense = senses.find((item) => item.ref === curated.ref);
    const sentence = inputs.sentences.get(curated.sentenceId);
    if (!sense || !sentence) {
      throw new Error(
        `"${term}": example ${curated.sentenceId} for ${curated.ref} has no match`,
      );
    }
    sense.examples.push(buildExample(sentence, curated.translation));
  }
}

function buildExample(
  sentence: TatoebaSnapshot,
  curatedTranslation: string,
): DatasetExample {
  const sourced = curatedTranslation ? undefined : sentence.translation;
  return {
    ref: sentence.id,
    sentence: { en: sentence.text, vi: sourced?.text ?? curatedTranslation },
    source: SOURCES.tatoeba.source,
    attribution: {
      author: sentence.author,
      license: SOURCES.tatoeba.license,
      translationRef: sourced?.id ?? null,
      translationAuthor: sourced?.author ?? null,
    },
    translationStatus: sourced
      ? TranslationStatus.SOURCED
      : TranslationStatus.AI_UNREVIEWED,
  };
}

function findOrphans(
  inputs: DatasetInputs,
  targets: Map<string, TargetWord>,
): string[] {
  return [
    ...inputs.senses.keys(),
    ...inputs.examples.keys(),
    ...inputs.topicOverrides.keys(),
  ]
    .filter((key) => !targets.has(key))
    .map((key) => `${key}: curated but not in any word list`);
}

function findUnknownTopics(overrides: Map<string, string>): string[] {
  return [...overrides]
    .filter(([, topicId]) => !isTopicId(topicId))
    .map(([key, topicId]) => `${key}: unknown topic "${topicId}"`);
}

function findMissing(words: DatasetWord[]): MissingData {
  const without = (field: 'cefrLevel' | 'phoneticUs' | 'phoneticUk') =>
    words.filter((word) => word[field] === null).map((word) => word.term);
  return {
    cefrLevel: without('cefrLevel'),
    phoneticUs: without('phoneticUs'),
    phoneticUk: without('phoneticUk'),
    examples: words
      .map((word) => ({
        term: word.term,
        found: word.senses.flatMap((sense) => sense.examples).length,
      }))
      .filter((item) => item.found < EXAMPLES_PER_WORD),
  };
}
