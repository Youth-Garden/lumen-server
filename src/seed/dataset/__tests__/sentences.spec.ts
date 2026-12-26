import { containsForm, inflect } from '../sentences';

describe('containsForm', () => {
  it.each([
    ['study', 'She studied all night.'],
    ['run', 'He is running late.'],
    ['ice cream', 'I love ice cream in summer.'],
    ['teacher', "That is my teacher's book."],
  ])('should find a form of "%s"', (term, sentence) => {
    expect(containsForm(sentence, inflect(term))).toBe(true);
  });

  it('should not match a word that only shares its letters', () => {
    expect(containsForm('The cathedral is old.', inflect('cat'))).toBe(false);
  });
});
