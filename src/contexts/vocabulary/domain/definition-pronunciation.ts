import type { WordFieldSource } from './types/word-source.type';

export const MAX_PHONETIC_LENGTH = 100;

export interface PronunciationFields {
  phoneticUs: string | null;
  phoneticUk: string | null;
  audioUsUrl: string | null;
  audioUkUrl: string | null;
}

export interface DefinitionPronunciation extends PronunciationFields {
  sources: Partial<Record<keyof PronunciationFields, WordFieldSource>>;
}

const FIELDS = [
  'phoneticUs',
  'phoneticUk',
  'audioUsUrl',
  'audioUkUrl',
] as const;

export function pickPronunciationFields({
  phoneticUs,
  phoneticUk,
  audioUsUrl,
  audioUkUrl,
}: PronunciationFields): PronunciationFields {
  return { phoneticUs, phoneticUk, audioUsUrl, audioUkUrl };
}

export function editPronunciation(
  fields: PronunciationFields,
  previous: DefinitionPronunciation[],
): DefinitionPronunciation {
  const sources: DefinitionPronunciation['sources'] = {};
  for (const field of FIELDS) {
    const unchanged = previous.find(
      (item) => item.sources[field] && item[field] === fields[field],
    );
    if (unchanged) sources[field] = unchanged.sources[field];
  }
  return { ...pickPronunciationFields(fields), sources };
}
