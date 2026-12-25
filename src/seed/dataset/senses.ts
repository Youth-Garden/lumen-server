import { TranslationStatus } from '../../shared/constants/enums';
import { PartOfSpeech } from '../../contexts/vocabulary/domain/types/part-of-speech';
import { DatasetSense } from './dataset.types';
import { termKey } from './ngsl';
import type { Oewn, OewnSense } from './oewn';
import { SOURCES } from './provenance';
import { findAntonyms, findSynonyms, isKnownTerm } from './relations';
import { parseTsv } from './tsv';
import { hasPartOfSpeech, WiktionaryEntry } from './wiktionary';

export interface CuratedSense {
  ref: string;
  partOfSpeech: string;
  definition: string;
  meaning: string;
}

const EDITORIAL_REF = /^lumen:/;

export function parseCuratedSenses(text: string): Map<string, CuratedSense[]> {
  const byTerm = new Map<string, CuratedSense[]>();
  for (const row of parseTsv(text)) {
    const { ref, partOfSpeech, definition, meaning } = row;
    const key = termKey(row.term);
    byTerm.set(key, [
      ...(byTerm.get(key) ?? []),
      { ref, partOfSpeech, definition, meaning },
    ]);
  }
  return byTerm;
}

export function buildSense(
  term: string,
  curated: CuratedSense,
  oewn: Oewn,
  wiktionary: WiktionaryEntry[],
  isKnown: isKnownTerm,
): DatasetSense {
  const sense = findWordNetSense(term, curated, oewn);
  // A curated part of speech or definition replaces the one from WordNet.
  const partOfSpeech = toPartOfSpeech(
    curated.partOfSpeech || sense?.partOfSpeech || '',
  );
  const definition =
    curated.definition ||
    (sense ? oewn.synsets.get(sense.synsetId)?.definition : undefined);
  if (!definition) {
    throw new Error(`"${term}": sense ${curated.ref} has no definition`);
  }
  const sourced = isSourcedMeaning(curated.meaning, partOfSpeech, wiktionary);
  const synonyms = sense ? findSynonyms(term, sense, oewn, isKnown) : [];
  return {
    ref: curated.ref,
    partOfSpeech,
    pronunciation: null,
    definition: { en: definition, vi: curated.meaning },
    source: curated.definition ? SOURCES.ai.source : SOURCES.oewn.source,
    translationSource: sourced ? SOURCES.wiktionary.source : SOURCES.ai.source,
    translationStatus: sourced
      ? TranslationStatus.SOURCED
      : TranslationStatus.AI_UNREVIEWED,
    synonyms,
    antonyms: sense ? findAntonyms(term, sense, synonyms, isKnown) : [],
    examples: [],
  };
}

export function findWordNetSense(
  term: string,
  curated: CuratedSense,
  oewn: Oewn,
): OewnSense | null {
  if (EDITORIAL_REF.test(curated.ref)) return null;
  const sense = oewn.senses
    .get(termKey(term))
    ?.find((item) => item.id === curated.ref);
  if (!sense) {
    throw new Error(`"${term}": unknown WordNet sense ${curated.ref}`);
  }
  return sense;
}

// A meaning counts as sourced only when every gloss in it is a Vietnamese
// translation that Wiktionary lists for the same word and part of speech.
export function isSourcedMeaning(
  meaning: string,
  partOfSpeech: PartOfSpeech,
  entries: WiktionaryEntry[],
): boolean {
  const translations = new Set(
    entries
      .filter((entry) => hasPartOfSpeech(entry, partOfSpeech))
      .flatMap((entry) => entry.vi.map(normalizeVietnamese)),
  );
  return meaning
    .split(',')
    .every((gloss) => translations.has(normalizeVietnamese(gloss)));
}

// Vietnamese allows two tone positions in these vowel pairs ("hoá", "hóa").
function normalizeVietnamese(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(
      /([ou])([aey])([\u0300\u0301\u0303\u0309\u0323])(?!\p{L})/gu,
      '$1$3$2',
    )
    .normalize('NFC');
}

function toPartOfSpeech(value: string): PartOfSpeech {
  const match = Object.values(PartOfSpeech).find(
    (pos) => pos.valueOf() === value,
  );
  if (!match) throw new Error(`Unknown part of speech: ${value}`);
  return match;
}
