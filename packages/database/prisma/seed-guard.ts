import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Fail-closed gate for the local demo seed.
 * Static URL checks run before any connection. A live
 * `SELECT current_database(), current_user` must then match the approved
 * demo role. Port 5435 and the e2e/test/prod database names are refused
 * even when they appear in .env.
 */

const APPROVED_DEMO_DATABASE = 'devlab';
const APPROVED_DEMO_USER = 'devlab';
const APPROVED_DEMO_HOSTS = new Set(['localhost', '127.0.0.1']);
const FORBIDDEN_PORTS = new Set([5435]);
const FORBIDDEN_DATABASES = new Set(['devlab_e2e', 'devlab_test']);

export type ParsedDatabaseUrl = {
  protocol: string;
  user: string;
  password: string;
  host: string;
  port: number;
  database: string;
};

export type DemoDatabaseProof = {
  parsed: ParsedDatabaseUrl;
  currentDatabase: string;
  currentUser: string;
  allowReset: boolean;
};

export type DemoUrlEvaluation =
  { ok: true; parsed: ParsedDatabaseUrl } | { ok: false; reason: string };

function sourceDir(): string {
  return __dirname;
}

export function parseDatabaseUrl(databaseUrl: string): ParsedDatabaseUrl {
  let url: URL;
  try {
    url = new URL(databaseUrl);
  } catch {
    throw new Error('Invalid DATABASE_URL: cannot parse the connection string.');
  }

  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error(`Invalid DATABASE_URL protocol: ${url.protocol}`);
  }

  const database = decodeURIComponent(url.pathname.replace(/^\//, '').split('/')[0] ?? '');
  if (!database) {
    throw new Error('Invalid DATABASE_URL: missing database name.');
  }

  const port = url.port ? Number(url.port) : 5432;
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Invalid DATABASE_URL port: ${url.port}`);
  }

  const user = decodeURIComponent(url.username);
  if (!user) {
    throw new Error('Invalid DATABASE_URL: missing user.');
  }

  return {
    protocol: url.protocol,
    user,
    password: decodeURIComponent(url.password),
    host: url.hostname,
    port,
    database,
  };
}

function databaseRejectionReason(database: string): string | undefined {
  const normalized = database.toLowerCase();
  if (FORBIDDEN_DATABASES.has(normalized) || normalized.includes('prod')) {
    return `Refusing demo seed against database "${database}".`;
  }
  return undefined;
}

/**
 * Static approval check. Does not open a connection.
 * `expectedPort` is the port declared for the demo database in .env.
 */
export function assertDemoDatabaseUrl(
  databaseUrl: string,
  expectedPort: number,
): ParsedDatabaseUrl {
  const parsed = parseDatabaseUrl(databaseUrl);
  const forbiddenDatabase = databaseRejectionReason(parsed.database);
  if (forbiddenDatabase) {
    throw new Error(forbiddenDatabase);
  }

  if (FORBIDDEN_PORTS.has(parsed.port)) {
    throw new Error(
      `Refusing demo seed against port ${parsed.port}. That port is reserved for the e2e database.`,
    );
  }

  if (!APPROVED_DEMO_HOSTS.has(parsed.host)) {
    throw new Error(`Refusing demo seed against host "${parsed.host}".`);
  }

  if (parsed.database !== APPROVED_DEMO_DATABASE) {
    throw new Error(
      `Refusing demo seed: database must be "${APPROVED_DEMO_DATABASE}" (got "${parsed.database}").`,
    );
  }

  if (parsed.user !== APPROVED_DEMO_USER) {
    throw new Error(
      `Refusing demo seed: user must be "${APPROVED_DEMO_USER}" (got "${parsed.user}").`,
    );
  }

  if (!Number.isInteger(expectedPort) || expectedPort <= 0) {
    throw new Error(`Invalid expected demo port: ${expectedPort}.`);
  }

  if (FORBIDDEN_PORTS.has(expectedPort)) {
    throw new Error(
      `Refusing demo seed: .env port ${expectedPort} is reserved for the e2e database.`,
    );
  }

  if (parsed.port !== expectedPort) {
    throw new Error(
      `Refusing demo seed: port ${parsed.port} does not match the .env demo port ${expectedPort}.`,
    );
  }

  return parsed;
}

export function evaluateDemoDatabaseUrl(
  databaseUrl: string,
  expectedPort: number,
): DemoUrlEvaluation {
  try {
    return { ok: true, parsed: assertDemoDatabaseUrl(databaseUrl, expectedPort) };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}

export function assertLiveDemoIdentity(currentDatabase: string, currentUser: string): void {
  const database = currentDatabase.trim();
  const user = currentUser.trim();
  const forbiddenDatabase = databaseRejectionReason(database);
  if (forbiddenDatabase) {
    throw new Error(forbiddenDatabase);
  }
  if (database !== APPROVED_DEMO_DATABASE) {
    throw new Error(
      `Connected database is "${database}", expected "${APPROVED_DEMO_DATABASE}". Refusing to seed.`,
    );
  }
  if (user !== APPROVED_DEMO_USER) {
    throw new Error(
      `Connected user is "${user}", expected "${APPROVED_DEMO_USER}". Refusing to seed.`,
    );
  }
}

export function assertResetPermitted(proof: DemoDatabaseProof): void {
  if (!proof.allowReset) {
    throw new Error('Refusing demo reset because allowReset is false.');
  }
  assertLiveDemoIdentity(proof.currentDatabase, proof.currentUser);
  if (
    !APPROVED_DEMO_HOSTS.has(proof.parsed.host) ||
    FORBIDDEN_PORTS.has(proof.parsed.port) ||
    proof.parsed.database !== APPROVED_DEMO_DATABASE ||
    proof.parsed.user !== APPROVED_DEMO_USER
  ) {
    throw new Error(
      'Refusing demo reset because the database proof is not an approved demo target.',
    );
  }
}

/** Read DATABASE_URL from env file text. Ignores comments and surrounding quotes. */
export function databaseUrlFromEnvText(text: string): string | undefined {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const separator = trimmed.indexOf('=');
    if (separator === -1) {
      continue;
    }
    const key = trimmed.slice(0, separator).trim();
    if (key !== 'DATABASE_URL') {
      continue;
    }
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value.length > 0 ? value : undefined;
  }
  return undefined;
}

function readDatabaseUrlFile(filePath: string): string | undefined {
  try {
    return databaseUrlFromEnvText(readFileSync(filePath, 'utf8'));
  } catch {
    return undefined;
  }
}

/**
 * Canonical demo URL from the repo .env (the file the seed script loads first).
 * Falls back to packages/database/.env when the root file has no DATABASE_URL.
 */
export function readCanonicalDemoDatabaseUrl(): string {
  const rootEnv = path.resolve(sourceDir(), '..', '..', '..', '.env');
  const packageEnv = path.resolve(sourceDir(), '..', '.env');
  const fromRoot = readDatabaseUrlFile(rootEnv);
  const fromPackage = readDatabaseUrlFile(packageEnv);
  const databaseUrl = fromRoot ?? fromPackage;
  if (!databaseUrl) {
    throw new Error(
      'Cannot confirm the demo database port. DATABASE_URL is missing from the repository .env.',
    );
  }
  return databaseUrl;
}

export function readExpectedDemoPort(): number {
  return parseDatabaseUrl(readCanonicalDemoDatabaseUrl()).port;
}

function sameTarget(left: ParsedDatabaseUrl, right: ParsedDatabaseUrl): boolean {
  return (
    left.host === right.host &&
    left.port === right.port &&
    left.database === right.database &&
    left.user === right.user &&
    left.password === right.password
  );
}

function targetDifference(left: ParsedDatabaseUrl, right: ParsedDatabaseUrl): string {
  const fields: Array<keyof ParsedDatabaseUrl> = ['host', 'port', 'database', 'user', 'password'];
  const mismatched = fields.filter((field) => left[field] !== right[field]);
  return mismatched.join(', ') || 'target';
}

export async function readLiveDatabaseIdentity(prisma: PrismaClient): Promise<{
  currentDatabase: string;
  currentUser: string;
}> {
  const rows = await prisma.$queryRaw<Array<Record<string, unknown>>>`
    SELECT current_database()::text AS current_database, current_user::text AS current_user
  `;
  const row = rows[0];
  if (!row) {
    throw new Error('Demo database identity check returned no row.');
  }

  const folded: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    folded[key.toLowerCase()] = value;
  }

  const currentDatabase = folded.current_database;
  const currentUser = folded.current_user;
  if (typeof currentDatabase !== 'string' || typeof currentUser !== 'string') {
    throw new Error('Demo database identity check returned an unexpected row.');
  }

  return { currentDatabase, currentUser };
}

/**
 * Verify the process DATABASE_URL and the live session are the approved demo
 * database. `allowReset` does not weaken the check. It is echoed on the proof
 * so callers can delete rows only after this function returns.
 */
export async function assertDemoDatabaseSafe(options: {
  allowReset: boolean;
}): Promise<DemoDatabaseProof> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set. Refusing to seed the demo database.');
  }

  const canonicalUrl = readCanonicalDemoDatabaseUrl();
  const expectedPort = parseDatabaseUrl(canonicalUrl).port;
  const parsed = assertDemoDatabaseUrl(databaseUrl, expectedPort);
  const canonical = assertDemoDatabaseUrl(canonicalUrl, expectedPort);

  if (!sameTarget(parsed, canonical)) {
    throw new Error(
      `DATABASE_URL does not match the repository .env (${targetDifference(parsed, canonical)}). Refusing to seed.`,
    );
  }

  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    await prisma.$connect();
    const live = await readLiveDatabaseIdentity(prisma);
    assertLiveDemoIdentity(live.currentDatabase, live.currentUser);
    return {
      parsed,
      currentDatabase: live.currentDatabase,
      currentUser: live.currentUser,
      allowReset: options.allowReset,
    };
  } finally {
    await prisma.$disconnect();
  }
}
