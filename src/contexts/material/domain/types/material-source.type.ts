export interface MaterialSource {
  source: string;
  license: string;
}

export type MaterialSources = Partial<
  Record<'text' | 'translation' | 'audio', MaterialSource>
>;
