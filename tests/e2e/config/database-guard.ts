import { APPROVED_E2E_DB, E2E_ENV_MARKER } from './constants';

export type ParsedDatabaseUrl = {
  protocol: string;
  user: string;
  password: string;
  host: string;
  port: number;
  database: string;
};

export type ApprovedDatabaseIdentity = {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
};

export type GuardInput = {
  databaseUrl: string;
  envMarker?: string | null;
  expected?: ApprovedDatabaseIdentity;
  marker?: string;
};

export type GuardResult =
  | { ok: true; parsed: ParsedDatabaseUrl }
  | { ok: false; reason: string };

/**
 * Parse a PostgreSQL connection URL without connecting.
 * Rejects opaque / non-postgres schemes early.
 */
export function parseDatabaseUrl(databaseUrl: string): ParsedDatabaseUrl {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error(`Invalid DATABASE_URL: cannot parse "${databaseUrl}"`);
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error(`Invalid DATABASE_URL protocol: ${url.protocol}`);
  }

  const database = url.pathname.replace(/^\//, '').split('?')[0] ?? '';
  if (!database) {
    throw new Error('Invalid DATABASE_URL: missing database name');
  }

  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Invalid DATABASE_URL port: ${url.port}`);
  }

  return {
    protocol: url.protocol,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    host: url.hostname,
    port,
    database,
  };
}

/**
 * Fail-closed static validation. Does not open a network connection.
 * Call before migrations, seeds, deletes, or cleanup.
 */
export function assertApprovedE2eDatabaseUrl(input: GuardInput): ParsedDatabaseUrl {
  const expected = input.expected ?? APPROVED_E2E_DB;
  const marker = input.marker ?? E2E_ENV_MARKER;

  if (!input.envMarker || input.envMarker !== marker) {
    throw new Error(
      `Unsafe E2E database configuration: E2E_ENV_MARKER must be exactly "${marker}". Got: ${JSON.stringify(input.envMarker ?? null)}`,
    );
  }

  const parsed = parseDatabaseUrl(input.databaseUrl);

  const checks: Array<[string, string | number, string | number]> = [
    ['host', parsed.host, expected.host],
    ['port', parsed.port, expected.port],
    ['database', parsed.database, expected.database],
    ['user', parsed.user, expected.user],
    ['password', parsed.password, expected.password],
  ];

  for (const [label, actual, want] of checks) {
    if (actual !== want) {
      throw new Error(
        `Unsafe E2E database configuration: ${label} must be ${JSON.stringify(want)} (got ${JSON.stringify(actual)}). Refusing migrations, seeds, and destructive cleanup.`,
      );
    }
  }

  // Extra explicit rejection of known development database names even if somehow remapped.
  const forbiddenDbNames = new Set(['devlab', 'devlab_test', 'postgres', 'production', 'prod']);
  if (forbiddenDbNames.has(parsed.database) && parsed.database !== expected.database) {
    throw new Error(`Refusing development/production database name: ${parsed.database}`);
  }

  return parsed;
}

/** Soft result form for unit tests. */
export function evaluateDatabaseUrlGuard(input: GuardInput): GuardResult {
  try {
    const parsed = assertApprovedE2eDatabaseUrl(input);
    return { ok: true, parsed };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
