import { findAuditChanges } from '../audit-changes';

describe('findAuditChanges', () => {
  it('should keep only the fields that differ', () => {
    expect(
      findAuditChanges(
        { term: 'apple', level: 'A1', image: null },
        { term: 'apple', level: 'A2', image: undefined },
      ),
    ).toEqual({ before: { level: 'A1' }, after: { level: 'A2' } });
  });

  it('should ignore the order of keys inside a field', () => {
    expect(
      findAuditChanges(
        { name: { en: 'Apple', vi: 'Táo' } },
        { name: { vi: 'Táo', en: 'Apple' } },
      ),
    ).toBeNull();
  });

  it('should keep everything when the target is created or deleted', () => {
    const word = { term: 'apple', level: null };

    expect(findAuditChanges(null, word)).toEqual({ before: null, after: word });
    expect(findAuditChanges(word, null)).toEqual({ before: word, after: null });
  });

  it('should cut long texts at any depth', () => {
    const changes = findAuditChanges(null, {
      short: 'a'.repeat(2000),
      notes: [{ en: 'b'.repeat(2001) }],
    });

    expect(changes?.after).toEqual({
      short: 'a'.repeat(2000),
      notes: [{ en: `${'b'.repeat(2000)}…` }],
    });
  });
});
