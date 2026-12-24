import { termKey } from './ngsl';
import type { Oewn, OewnSense } from './oewn';

export type isKnownTerm = (term: string) => boolean;

const MAX_RELATIONS = 5;
const UNSUITABLE =
  /\b(ass|asshole|bastard|bitch|cock|cunt|dick|fuck\w*|nigg\w*|piss\w*|prick|shit\w*|slut|tit|whore|screw)\b/i;

const SPELLING_VARIANTS: [RegExp, string][] = [
  [/[\s'-]/g, ''],
  [/our/g, 'or'],
  [/is(e|ed|er|ing|ation)$/g, 'iz$1'],
  [/tre$/g, 'ter'],
  [/ogue$/g, 'og'],
  [/ce$/g, 'se'],
  [/ae/g, 'e'],
  [/gement$/g, 'gment'],
  [/([a-z])\1/g, '$1'],
];

export function findSynonyms(
  term: string,
  sense: OewnSense,
  oewn: Oewn,
  isKnown: isKnownTerm,
): string[] {
  const members = oewn.synsets.get(sense.synsetId)?.members ?? [];
  return pickRelated(term, members, isKnown);
}

export function findAntonyms(
  term: string,
  sense: OewnSense,
  synonyms: string[],
  isKnown: isKnownTerm,
): string[] {
  return pickRelated(term, sense.antonyms, isKnown).filter(
    (antonym) => !synonyms.includes(antonym),
  );
}

function pickRelated(
  term: string,
  candidates: string[],
  isKnown: isKnownTerm,
): string[] {
  const spellings = new Set([spellingKey(term)]);
  const picked: string[] = [];
  for (const candidate of candidates) {
    const spelling = spellingKey(candidate);
    if (
      spellings.has(spelling) ||
      UNSUITABLE.test(candidate) ||
      !isKnown(candidate)
    ) {
      continue;
    }
    spellings.add(spelling);
    picked.push(candidate);
  }
  return picked.slice(0, MAX_RELATIONS);
}

function spellingKey(term: string): string {
  return SPELLING_VARIANTS.reduce(
    (key, [pattern, replacement]) => key.replace(pattern, replacement),
    termKey(term),
  );
}
