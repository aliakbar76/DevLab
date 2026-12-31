import {
  PROFILE_MOBILE_CANONICAL_PATTERN,
  PROFILE_NATIONAL_ID_LENGTH,
  PROFILE_TIME_ZONE,
} from './profile-policy.js';

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/** Converts Persian and Arabic-Indic digits to ASCII. Leaves other characters unchanged. */
export function toAsciiDigits(value: string): string {
  let result = '';
  for (const char of value) {
    const persian = PERSIAN_DIGITS.indexOf(char);
    if (persian >= 0) {
      result += String(persian);
      continue;
    }
    const arabic = ARABIC_DIGITS.indexOf(char);
    if (arabic >= 0) {
      result += String(arabic);
      continue;
    }
    result += char;
  }
  return result;
}

export function trimToNull(value: string | null | undefined): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/**
 * Canonical Iranian mobile: +989XXXXXXXXX.
 * Accepts 09…, +989…, and 00989… after digit conversion. Does not prove ownership.
 */
export function normalizeIranianMobile(raw: string): string | null {
  const compact = toAsciiDigits(raw).trim().replace(/[\s-]/g, '');
  if (compact.length === 0) {
    return null;
  }

  let national: string | null = null;
  if (/^09\d{9}$/.test(compact)) {
    national = compact.slice(1);
  } else if (/^\+989\d{9}$/.test(compact)) {
    national = compact.slice(3);
  } else if (/^00989\d{9}$/.test(compact)) {
    national = compact.slice(4);
  }

  if (!national) {
    return null;
  }

  const canonical = `+98${national}`;
  return PROFILE_MOBILE_CANONICAL_PATTERN.test(canonical) ? canonical : null;
}

export function normalizeNationalId(raw: string): string {
  return toAsciiDigits(raw).trim();
}

/**
 * Structural Iranian national-ID check (length, digits, checksum, repeated digits).
 * This does not verify that the identifier belongs to a real person.
 */
export function isStructurallyValidNationalId(value: string): boolean {
  if (!/^\d{10}$/.test(value) || value.length !== PROFILE_NATIONAL_ID_LENGTH) {
    return false;
  }
  if (/^(\d)\1{9}$/.test(value)) {
    return false;
  }

  const digits = value.split('').map((digit) => Number(digit));
  const checksum = digits[9] ?? -1;
  let sum = 0;
  for (let index = 0; index < 9; index += 1) {
    sum += (digits[index] ?? 0) * (10 - index);
  }
  const remainder = sum % 11;
  return remainder < 2 ? checksum === remainder : checksum === 11 - remainder;
}

export function isRealIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year && utc.getUTCMonth() === month - 1 && utc.getUTCDate() === day
  );
}

export function normalizeBirthDateInput(raw: string): string {
  return toAsciiDigits(raw).trim();
}

function zonedYmd(now: Date, timeZone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    year: Number(lookup.year),
    month: Number(lookup.month),
    day: Number(lookup.day),
  };
}

export function formatIsoDate(parts: { year: number; month: number; day: number }): string {
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

/** Calendar date in the profile timezone. Tests inject `now`. */
export function currentProfileDate(now: Date = new Date(), timeZone = PROFILE_TIME_ZONE): string {
  return formatIsoDate(zonedYmd(now, timeZone));
}

export function compareIsoDates(left: string, right: string): number {
  return left.localeCompare(right);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function anniversaryInYear(birthDate: string, year: number): string {
  const month = birthDate.slice(5, 7);
  const day = birthDate.slice(8, 10);
  if (month === '02' && day === '29' && !isLeapYear(year)) {
    return `${year}-03-01`;
  }
  return `${year}-${month}-${day}`;
}

/** Completed calendar years as of `today` (YYYY-MM-DD). */
export function ageOnDate(birthDate: string, today: string): number {
  const birthYear = Number(birthDate.slice(0, 4));
  const todayYear = Number(today.slice(0, 4));
  let age = todayYear - birthYear;
  if (compareIsoDates(today, anniversaryInYear(birthDate, todayYear)) < 0) {
    age -= 1;
  }
  return age;
}

const FULL_NAME_PATTERN = /^[\p{L}\p{M}](?:[\p{L}\p{M} .'\u2019-]*[\p{L}\p{M}.])?$/u;
const SKILL_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .+#/_-]*$/u;

export function isAllowedFullName(value: string): boolean {
  return FULL_NAME_PATTERN.test(value);
}

export function isAllowedSkill(value: string): boolean {
  return SKILL_PATTERN.test(value);
}

export function normalizeSkillLabel(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** Deduplicate case-insensitively while keeping the first readable label. */
export function normalizeSkills(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const label = normalizeSkillLabel(raw);
    if (label.length === 0) {
      continue;
    }
    const key = label.toLocaleLowerCase('en-US');
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(label);
  }
  return result;
}

export function parseWorkExperience(value: unknown): number | null {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      return null;
    }
    return value;
  }
  if (typeof value === 'string') {
    const normalized = toAsciiDigits(value).trim();
    if (!/^\d+$/.test(normalized)) {
      return null;
    }
    return Number(normalized);
  }
  return null;
}

export function parseOptionalHttpUrl(value: string): string | null {
  if (value.length > 2048) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  if (!parsed.hostname) {
    return null;
  }
  return parsed.toString();
}
