/** Postgres accepts at most 65,535 parameters in one statement. */
const ROWS_PER_STATEMENT = 1000;

export function toChunks<T>(rows: T[]): T[][] {
  return Array.from(
    { length: Math.ceil(rows.length / ROWS_PER_STATEMENT) },
    (_, index) =>
      rows.slice(index * ROWS_PER_STATEMENT, (index + 1) * ROWS_PER_STATEMENT),
  );
}
