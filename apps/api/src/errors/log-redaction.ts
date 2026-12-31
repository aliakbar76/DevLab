const SENSITIVE_KEY =
  /token|cookie|password|authorization|csrf|secret|refresh|session/i;

export type SafeLogValue = string | number | boolean | null;

export function sanitizeLogDetails(
  details: Record<string, unknown>,
): Record<string, SafeLogValue> {
  const safe: Record<string, SafeLogValue> = {};
  for (const [key, value] of Object.entries(details)) {
    if (value === undefined) continue;
    if (SENSITIVE_KEY.test(key)) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      safe[key] = value;
      continue;
    }
    if (value === null) {
      safe[key] = null;
    }
  }
  return safe;
}

export function routeTemplate(request: {
  routeOptions?: { url?: string };
  url?: string;
}): string {
  return request.routeOptions?.url ?? 'unmatched';
}
