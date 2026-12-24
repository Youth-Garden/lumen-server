import { isBlankAnswer, scoreLesson, scoreText } from '../dictation-scoring';

const describeTokens = (original: string, typed: string) =>
  scoreText(original, typed).tokens.map(
    ({ status, expected, typed: word }) =>
      `${status} ${expected ?? '-'}/${word ?? '-'}`,
  );

describe('scoreText', () => {
  it.each([
    ['Sure, what do you need?', 'sure what do you need', 100],
    ['Sure, what do you need?', 'sure what you needs', 60],
    ["I don't know.", 'i dont know', 100],
    ["I don't know.", 'I do not know', 50],
    ['It is late.', 'late is it', 33],
    ['Good morning.', 'good morning everyone', 66],
    ['Good morning.', '', 0],
    ['Good morning.', ' ?! ', 0],
    ['A well-known actor.', 'a well known actor', 100],
    ['A well-known actor.', 'a wellknown actor', 50],
    ["It's o’clock.", 'its O`CLOCK', 100],
    ['He said ‘yes’.', 'he said yes', 100],
    ['Don´t go.', 'dont go', 100],
    ['Ｆｕｌｌ width', 'full width', 100],
    ['Wait — now…', 'wait   now', 100],
    ['A café', 'a cafe\u0301', 100],
  ])('should score %p typed as %p with %i', (original, typed, score) => {
    expect(scoreText(original, typed).score).toBe(score);
  });

  it.each([
    [
      'Sure, what do you need?',
      'sure what you needs',
      [
        'CORRECT Sure,/sure',
        'CORRECT what/what',
        'MISSING do/-',
        'CORRECT you/you',
        'WRONG need?/needs',
      ],
    ],
    [
      "I don't know.",
      'I do not know',
      ['CORRECT I/I', "WRONG don't/do", 'EXTRA -/not', 'CORRECT know./know'],
    ],
    [
      'Good morning.',
      'good morning everyone',
      ['CORRECT Good/good', 'CORRECT morning./morning', 'EXTRA -/everyone'],
    ],
    [
      'It is late.',
      'late is it',
      [
        'EXTRA -/late',
        'EXTRA -/is',
        'CORRECT It/it',
        'MISSING is/-',
        'MISSING late./-',
      ],
    ],
    [
      'A well-known actor.',
      'a well actor',
      [
        'CORRECT A/a',
        'CORRECT well-/well',
        'MISSING known/-',
        'CORRECT actor./actor',
      ],
    ],
    ['Good morning.', '', ['MISSING Good/-', 'MISSING morning./-']],
    ['No, no, no.', 'no', ['CORRECT No,/no', 'MISSING no,/-', 'MISSING no./-']],
  ])('should compare %p with %p word by word', (original, typed, tokens) => {
    expect(describeTokens(original, typed)).toEqual(tokens);
  });
});

describe('isBlankAnswer', () => {
  it.each([
    ['', true],
    [" '’ -- … ", true],
    ['a', false],
  ])('should tell that %p is blank: %p', (typed, expected) => {
    expect(isBlankAnswer(typed)).toBe(expected);
  });
});

describe('scoreLesson', () => {
  const sentences = [
    { id: 'a', sequenceNumber: 1, text: { en: 'Good morning.', vi: 'Chào' } },
    { id: 'b', sequenceNumber: 2, text: { en: 'It is late.', vi: 'Trễ rồi' } },
    { id: 'c', sequenceNumber: 3, text: { en: 'Go home.', vi: 'Về đi' } },
  ];

  it('should count sentences that were left empty or not sent', () => {
    const result = scoreLesson(
      sentences,
      new Map([
        ['a', 'good morning'],
        ['b', ' '],
      ]),
    );

    expect(result).toMatchObject({
      score: 33,
      correctCount: 1,
      answeredCount: 1,
    });
    expect(result.sentences.map(({ userInput }) => userInput)).toEqual([
      'good morning',
      ' ',
      '',
    ]);
  });

  it('should stay below 100 when one word of a long lesson is wrong', () => {
    const long = Array.from({ length: 100 }, (_, index) => ({
      id: String(index),
      sequenceNumber: index + 1,
      text: { en: 'one two three' },
    }));
    const answers = new Map(long.map(({ id }) => [id, 'one two three']));
    expect(scoreLesson(long, answers).score).toBe(100);

    answers.set('7', 'one two tree');

    expect(scoreLesson(long, answers).score).toBe(99);
  });
});
