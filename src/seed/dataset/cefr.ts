import { parseCsv } from './csv';
import { PartOfSpeech } from '../../contexts/vocabulary/domain/types/part-of-speech';
import { termKey } from './ngsl';

const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

// "vern" is a typo in Octanove. The profiles label auxiliaries as "be-verb", "do-verb", "modal auxiliary", etc.
const POS_ALIASES: [RegExp, PartOfSpeech][] = [
  [/^(verb|vern|.+-verb|modal auxiliary)$/, PartOfSpeech.VERB],
  [/^number$/, PartOfSpeech.NUMERAL],
];

export type CefrProfile = Map<string, Map<string, string>>;

export function parseCefrProfile(text: string): CefrProfile {
  const profile: CefrProfile = new Map();
  for (const row of parseCsv(text)) {
    if (!CEFR_LEVELS.includes(row.CEFR)) {
      throw new Error(`Unknown CEFR level: ${JSON.stringify(row)}`);
    }
    const pos =
      POS_ALIASES.find(([pattern]) => pattern.test(row.pos))?.[1] ?? row.pos;
    for (const headword of row.headword.split('/')) {
      const key = termKey(headword.trim());
      const levels = profile.get(key) ?? new Map<string, string>();
      const known = levels.get(pos);
      if (!known || known > row.CEFR) levels.set(pos, row.CEFR);
      profile.set(key, levels);
    }
  }
  return profile;
}

// The level of the word's main part of speech, or its lowest listed level.
export function findCefrLevel(
  profile: CefrProfile,
  term: string,
  partsOfSpeech: PartOfSpeech[],
): string | null {
  const levels = profile.get(termKey(term));
  if (!levels) return null;
  for (const pos of partsOfSpeech) {
    const level = levels.get(pos);
    if (level) return level;
  }
  return [...levels.values()].sort()[0];
}
