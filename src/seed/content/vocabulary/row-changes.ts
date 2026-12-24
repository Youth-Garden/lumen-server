import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

export type SeedRow<Fields> = Fields & { id: string };

// Collects what a load would do to one table, without touching it.
export class RowChanges<Fields extends object> {
  readonly added: SeedRow<Fields>[] = [];
  readonly changed: SeedRow<Fields>[] = [];
  readonly removed: string[] = [];
  kept = 0;

  put(current: SeedRow<Fields> | undefined, fields: Fields, id?: string) {
    const row = { ...fields, id: current?.id ?? id ?? randomUUID() };
    if (!current) {
      this.added.push(row);
    } else if (isUnchanged(current, fields)) {
      this.kept++;
    } else {
      this.changed.push(row);
    }
    return row.id;
  }
}

function isUnchanged<Fields extends object>(
  current: Fields,
  fields: Fields,
): boolean {
  return (Object.keys(fields) as (keyof Fields)[]).every((key) =>
    isDeepStrictEqual(current[key], fields[key]),
  );
}
