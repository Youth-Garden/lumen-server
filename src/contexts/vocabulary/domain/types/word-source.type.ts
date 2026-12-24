export enum TranslationStatus {
  SOURCED = 'SOURCED',
  AI_UNREVIEWED = 'AI_UNREVIEWED',
  HUMAN_REVIEWED = 'HUMAN_REVIEWED',
}

export interface WordFieldSource {
  source: string;
  license: string;
  estimated?: boolean;
}

export type SourcedWordField =
  | 'cefrLevel'
  | 'phoneticUs'
  | 'phoneticUk'
  | 'audioUsUrl'
  | 'audioUkUrl'
  | 'relations';

export type WordSources = Partial<Record<SourcedWordField, WordFieldSource>>;

export interface ExampleAttribution {
  author: string | null;
  license: string | null;
  translationRef?: string | null;
  translationAuthor?: string | null;
}

export function isCefrLevelEstimated(sources: WordSources | null): boolean {
  return sources?.cefrLevel?.estimated === true;
}
