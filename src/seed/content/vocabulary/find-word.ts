const NON_ASCII = /[^\x20-\x7e]/g;

// Finds a stored word by its term. The old seed read files in the wrong
// encoding, so "café" may be stored as "cafÃ©" or "caf\ufffd".
export function findByTerm<T>(
  byLowerTerm: Map<string, T>,
  term: string,
): T | undefined {
  const spellings = [
    term,
    Buffer.from(term, 'utf8').toString('latin1'),
    term.replace(NON_ASCII, '\ufffd'),
  ];
  return spellings
    .map((spelling) => byLowerTerm.get(spelling.toLowerCase()))
    .find((match) => match !== undefined);
}
