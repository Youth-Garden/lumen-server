export interface StudiedWord {
  wordId: string;
  studiedAt: Date;
  localDate: string;
}

/** Holds a word once per day of the learner, however often it was reviewed. */
export class WordsStudiedEvent {
  constructor(
    public readonly userId: string,
    public readonly words: StudiedWord[],
  ) {}
}
