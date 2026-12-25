import { AggregateRoot } from '@nestjs/cqrs';
import { VocabularyDefinition } from '../entities/vocabulary-definition.entity';
import { VocabularyWordRelation } from '../entities/vocabulary-word-relation.entity';
import {
  isCefrLevelEstimated,
  type WordSources,
} from '../types/word-source.type';

export class VocabularyWord extends AggregateRoot {
  private constructor(
    private readonly _id: string,
    private readonly _term: string,
    private readonly _phonetic: string | null,
    private readonly _audioUrl: string | null,
    private readonly _cefrLevel: string | null,
    private readonly _definitions: VocabularyDefinition[] = [],
    private readonly _imageUrl: string | null = null,
    private readonly _audioUsUrl: string | null = null,
    private readonly _audioUkUrl: string | null = null,
    private readonly _phoneticUs: string | null = null,
    private readonly _phoneticUk: string | null = null,
    private readonly _relations: VocabularyWordRelation[] = [],
    private readonly _sources: WordSources | null = null,
  ) {
    super();
  }

  static restore(
    id: string,
    term: string,
    phonetic: string | null,
    audioUrl: string | null,
    cefrLevel: string | null,
    definitions: VocabularyDefinition[],
    imageUrl: string | null = null,
    audioUsUrl: string | null = null,
    audioUkUrl: string | null = null,
    phoneticUs: string | null = null,
    phoneticUk: string | null = null,
    relations: VocabularyWordRelation[] = [],
    sources: WordSources | null = null,
  ): VocabularyWord {
    return new VocabularyWord(
      id,
      term,
      phonetic,
      audioUrl,
      cefrLevel,
      definitions,
      imageUrl,
      audioUsUrl,
      audioUkUrl,
      phoneticUs,
      phoneticUk,
      relations,
      sources,
    );
  }

  get id(): string {
    return this._id;
  }

  get term(): string {
    return this._term;
  }

  get phonetic(): string | null {
    return this._phonetic;
  }

  get phoneticUs(): string | null {
    return this._phoneticUs;
  }

  get phoneticUk(): string | null {
    return this._phoneticUk;
  }

  get audioUrl(): string | null {
    return this._audioUrl;
  }

  get audioUsUrl(): string | null {
    return this._audioUsUrl;
  }

  get audioUkUrl(): string | null {
    return this._audioUkUrl;
  }

  get cefrLevel(): string | null {
    return this._cefrLevel;
  }

  get definitions(): VocabularyDefinition[] {
    return this._definitions;
  }

  get imageUrl(): string | null {
    return this._imageUrl;
  }

  get relations(): VocabularyWordRelation[] {
    return this._relations;
  }

  get sources(): WordSources | null {
    return this._sources;
  }

  get cefrLevelEstimated(): boolean {
    return isCefrLevelEstimated(this._sources);
  }
}
