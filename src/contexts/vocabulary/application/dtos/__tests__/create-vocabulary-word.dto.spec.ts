import { AppException } from '../../../../../shared/domain/exceptions';
import { createValidationPipe } from '../../../../../shared/presentation/pipes/validation.pipe';
import { CreateVocabularyWordDto } from '../create-vocabulary-word.dto';

const own = {
  phoneticUs: '/əbˈdʒɛkt/',
  phoneticUk: null,
  audioUsUrl: 'https://audio.com/object-verb.mp3',
  audioUkUrl: null,
};

const send = async (pronunciation?: unknown): Promise<string[]> => {
  const definition = {
    partOfSpeech: 'noun',
    definitionEn: 'A thing',
    translationVi: 'đồ vật',
    examples: [],
  };
  const body = {
    term: 'object',
    definitions: [definition, { ...definition, pronunciation }],
  };
  try {
    await createValidationPipe().transform(body, {
      type: 'body',
      metatype: CreateVocabularyWordDto,
    });
    return [];
  } catch (error) {
    if (!(error instanceof AppException)) throw error;
    return (error.errors ?? []).map(({ field }) => field ?? '');
  }
};

describe('CreateVocabularyWordDto pronunciation', () => {
  it.each([
    ['missing', undefined],
    ['null', null],
    ['an object with four fields', own],
    ['an object with 100 characters', { ...own, phoneticUs: 'a'.repeat(100) }],
  ])('should accept %s', async (_, pronunciation) => {
    expect(await send(pronunciation)).toEqual([]);
  });

  it.each([
    ['text', '/x/', ''],
    ['a list', [own], ''],
    ['a missing field', { ...own, audioUkUrl: undefined }, '.audioUkUrl'],
    ['an empty text', { ...own, phoneticUk: '' }, '.phoneticUk'],
    ['101 characters', { ...own, phoneticUs: 'a'.repeat(101) }, '.phoneticUs'],
    ['a number', { ...own, audioUsUrl: 1 }, '.audioUsUrl'],
  ])('should reject %s', async (_, pronunciation, field) => {
    expect(await send(pronunciation)).toContain(
      `definitions.1.pronunciation${field}`,
    );
  });
});
