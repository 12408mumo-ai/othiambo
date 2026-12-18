/** Map known database errors without displaying raw response bodies or secrets. */
export function mapDbError(message: string, code?: string): string {
  if (code === '42501' || /row-level security|permission denied/i.test(message)) {
    return 'Your account cannot access this data. Ask an administrator to review its database permissions.';
  }
  if (code === '42703' || code === 'PGRST204' || /column .* does not exist|could not find .* column/i.test(message)) {
    return 'A required database column is missing. Check that this deployment matches the existing database schema.';
  }
  if (code === '42P01' || code === 'PGRST205' || /relation .* does not exist|could not find the table/i.test(message)) {
    return 'A required database table is missing. Check that this deployment is connected to the correct project and schema.';
  }
  if (code === '23505' || /duplicate key/i.test(message)) return 'That value is already in use. Choose a different name or slug.';
  if (code === '23514' || /check constraint/i.test(message)) return 'The value is not allowed. Check the status and price fields.';
  if (/failed to fetch|network|fetch failed/i.test(message)) return 'Could not reach the database. Check your connection and try again.';
  return 'The request could not be completed. Try again, or ask an administrator to check the database connection and permissions.';
}

/** An actionable and safe summary for a dashboard query, without raw payloads. */
export function dashboardQueryError(operation: string, error: { message?: string; code?: string }): Error {
  const code = error.code && /^[A-Z0-9]{5,12}$/.test(error.code) ? error.code : undefined;
  // A sanitized code and operation help diagnose failures without leaking tokens,
  // response bodies, product records, or database error details into logs.
  console.error('Dashboard query failed', { operation, code: code ?? 'unknown' });
  return new Error(`${operation}: ${mapDbError(error.message ?? '', code)}${code ? ` (Error ${code})` : ''}`);
}
