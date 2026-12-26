import type { WordFieldSource } from '../../contexts/vocabulary/domain/types/word-source.type';

export const SOURCES = {
  cefrJ: {
    source: 'CEFR-J Vocabulary Profile 1.5',
    license: 'Free for research and commercial use with citation',
  },
  octanove: {
    source: 'Octanove Vocabulary Profile C1/C2 1.0',
    license: 'CC BY-SA 4.0',
  },
  oewn: {
    source: 'Open English WordNet 2025',
    license: 'CC BY 4.0 and WordNet License',
  },
  cmudict: {
    source: 'CMU Pronouncing Dictionary',
    license: 'BSD-2-Clause',
  },
  britfone: { source: 'Britfone 3.0.1', license: 'MIT' },
  wiktionary: { source: 'English Wiktionary', license: 'CC BY-SA 4.0' },
  tatoeba: { source: 'Tatoeba', license: 'CC BY 2.0 FR' },
  ai: { source: 'AI', license: 'Original content' },
} as const satisfies Record<string, WordFieldSource>;
