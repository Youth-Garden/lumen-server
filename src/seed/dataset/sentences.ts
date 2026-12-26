export interface TatoebaSentence {
  id: string;
  text: string;
  author: string;
}

export interface TatoebaSnapshot extends TatoebaSentence {
  translation?: TatoebaSentence;
}

export const MIN_EXAMPLE_WORDS = 4;
export const MAX_EXAMPLE_WORDS = 14;

const SUFFIX_RULES: { ending: RegExp; cut: number; add: string[] }[] = [
  { ending: /[^aeiou]y$/, cut: 1, add: ['ies', 'ied', 'ier', 'iest'] },
  { ending: /ie$/, cut: 2, add: ['ying'] },
  { ending: /e$/, cut: 1, add: ['ing', 'ed', 'er', 'est'] },
  { ending: /(s|x|z|ch|sh|o)$/, cut: 0, add: ['es'] },
  { ending: /[^e]$/, cut: 0, add: ['ed', 'ing', 'er', 'est'] },
];
const DOUBLED_CONSONANT = /^[^aeiou]*[aeiou][^aeiouwxy]$/;

export function inflect(term: string): Set<string> {
  const base = term.toLowerCase();
  const forms = new Set([base, `${base}s`]);
  for (const { ending, cut, add } of SUFFIX_RULES) {
    if (!ending.test(base)) continue;
    const stem = base.slice(0, base.length - cut);
    add.forEach((suffix) => forms.add(stem + suffix));
  }
  if (DOUBLED_CONSONANT.test(base)) {
    ['ed', 'ing', 'er', 'est'].forEach((suffix) =>
      forms.add(base + base.slice(-1) + suffix),
    );
  }
  return forms;
}

export function tokenize(sentence: string): string[] {
  return (
    sentence
      .toLowerCase()
      .replace(/’/g, "'")
      .match(/[\p{L}\d]+(?:['-][\p{L}\d]+)*/gu) ?? []
  );
}

export function containsForm(
  sentence: string,
  forms: Iterable<string>,
): boolean {
  const text = ` ${tokenize(sentence).join(' ')} `.replace(/'s /g, ' ');
  for (const form of forms) {
    if (text.includes(` ${form.toLowerCase().replace(/’/g, "'")} `))
      return true;
  }
  return false;
}
