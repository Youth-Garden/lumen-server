import { QueryFailedError } from 'typeorm';

export function isConstraintViolation(
  error: unknown,
  constraint: string,
): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError: unknown = error.driverError;
  return (
    driverError instanceof Error &&
    'constraint' in driverError &&
    driverError.constraint === constraint
  );
}
