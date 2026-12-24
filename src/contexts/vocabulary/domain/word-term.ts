export const MAX_TERM_LENGTH = 100;

export function normalizeTerm(term: string): string {
  return term.trim().replace(/\s+/g, ' ');
}
