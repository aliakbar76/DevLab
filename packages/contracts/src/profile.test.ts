import { describe, expect, it } from 'vitest';
import {
  PROFILE_BIOGRAPHY_MAX,
  PROFILE_FULL_NAME_MAX,
  PROFILE_MESSAGES,
  PROFILE_SKILLS_MAX_COUNT,
} from './profile-policy.js';
import {
  ageOnDate,
  currentProfileDate,
  isStructurallyValidNationalId,
  normalizeIranianMobile,
  normalizeNationalId,
  normalizeSkills,
  parseWorkExperience,
  toAsciiDigits,
} from './profile-normalize.js';
import {
  createCompleteProfileSchema,
  createMergedProfileSchema,
  createUpdateProfileSchema,
  mergeProfileUpdate,
} from './profile.js';

const TODAY = '2026-06-15';
const completeSchema = createCompleteProfileSchema({ today: TODAY });
const updateSchema = createUpdateProfileSchema({ today: TODAY });
const mergedSchema = createMergedProfileSchema({ today: TODAY });

/** Structurally valid national ID with a leading zero. */
const VALID_NATIONAL_ID = '0013542419';

function validComplete(overrides: Record<string, unknown> = {}) {
  return {
    fullName: 'علی رضایی',
    mobile: '09123456789',
    nationalId: VALID_NATIONAL_ID,
    birthDate: '1990-06-15',
    workExperience: 0,
    employmentType: 'employed',
    companyName: 'DevLab',
    skills: ['TypeScript', 'Node.js'],
    termsAcceptance: true,
    ...overrides,
  };
}

describe('profile normalization', () => {
  it('converts Persian and Arabic digits and is idempotent', () => {
    expect(toAsciiDigits('۰۹۱۲')).toBe('0912');
    expect(toAsciiDigits('٠٩١٢')).toBe('0912');
    expect(toAsciiDigits(toAsciiDigits('۰۹'))).toBe('09');
  });

  it('canonicalizes accepted Iranian mobile forms', () => {
    expect(normalizeIranianMobile('09123456789')).toBe('+989123456789');
    expect(normalizeIranianMobile('+989123456789')).toBe('+989123456789');
    expect(normalizeIranianMobile('00989123456789')).toBe('+989123456789');
    expect(normalizeIranianMobile('۰۹۱۲۳۴۵۶۷۸۹')).toBe('+989123456789');
    expect(normalizeIranianMobile('+98 912 345 6789')).toBe('+989123456789');
  });

  it('rejects incorrect mobile country codes, prefixes, and lengths', () => {
    expect(normalizeIranianMobile('+447911123456')).toBeNull();
    expect(normalizeIranianMobile('08123456789')).toBeNull();
    expect(normalizeIranianMobile('0912345678')).toBeNull();
    expect(normalizeIranianMobile('091234567890')).toBeNull();
    expect(normalizeIranianMobile('9123456789')).toBeNull();
  });

  it('preserves national ID leading zeros after digit conversion', () => {
    expect(normalizeNationalId('۰۰۱۳۵۴۲۴۱۹')).toBe(VALID_NATIONAL_ID);
    expect(isStructurallyValidNationalId(VALID_NATIONAL_ID)).toBe(true);
  });

  it('rejects repeated-digit and invalid checksum national IDs', () => {
    expect(isStructurallyValidNationalId('0000000000')).toBe(false);
    expect(isStructurallyValidNationalId('1111111111')).toBe(false);
    expect(isStructurallyValidNationalId('0013542410')).toBe(false);
    expect(isStructurallyValidNationalId('123')).toBe(false);
  });

  it('deduplicates skills case-insensitively and keeps the first label', () => {
    expect(normalizeSkills(['React Native', 'react native', 'C++', 'C#'])).toEqual([
      'React Native',
      'C++',
      'C#',
    ]);
  });

  it('does not coerce empty work experience to zero', () => {
    expect(parseWorkExperience('')).toBeNull();
    expect(parseWorkExperience('0')).toBe(0);
    expect(parseWorkExperience(0)).toBe(0);
    expect(parseWorkExperience('1.5')).toBeNull();
    expect(parseWorkExperience(-1)).toBe(-1);
    expect(completeSchema.safeParse(validComplete({ workExperience: -1 })).success).toBe(false);
    expect(parseWorkExperience(Number.NaN)).toBeNull();
    expect(parseWorkExperience(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('computes calendar age including leap-day anniversaries', () => {
    expect(ageOnDate('2008-06-15', TODAY)).toBe(18);
    expect(ageOnDate('2008-06-16', TODAY)).toBe(17);
    expect(ageOnDate('2004-02-29', '2026-02-28')).toBe(21);
    expect(ageOnDate('2004-02-29', '2026-03-01')).toBe(22);
  });

  it('formats the profile calendar date in Asia/Tehran', () => {
    expect(currentProfileDate(new Date('2026-06-15T20:30:00.000Z'))).toBe('2026-06-16');
  });
});

describe('completeProfileSchema', () => {
  it('accepts a valid payload and normalizes mobile and national ID', () => {
    const parsed = completeSchema.parse(validComplete({
      mobile: '۰۰۹۸۹۱۲۳۴۵۶۷۸۹',
      nationalId: '۰۰۱۳۵۴۲۴۱۹',
      workExperience: '0',
    }));
    expect(parsed.mobile).toBe('+989123456789');
    expect(parsed.nationalId).toBe(VALID_NATIONAL_ID);
    expect(parsed.workExperience).toBe(0);
    expect(parsed.address).toBeUndefined();
  });

  it('enforces full name length boundaries and allows punctuation', () => {
    expect(completeSchema.safeParse(validComplete({ fullName: 'Li' })).success).toBe(true);
    expect(completeSchema.safeParse(validComplete({ fullName: "O'Connor-Smith" })).success).toBe(
      true,
    );
    expect(completeSchema.safeParse(validComplete({ fullName: 'A' })).success).toBe(false);
    expect(
      completeSchema.safeParse(validComplete({ fullName: 'N'.repeat(PROFILE_FULL_NAME_MAX) }))
        .success,
    ).toBe(true);
    expect(
      completeSchema.safeParse(validComplete({ fullName: 'N'.repeat(PROFILE_FULL_NAME_MAX + 1) }))
        .success,
    ).toBe(false);
    expect(completeSchema.safeParse(validComplete({ fullName: 'Ali123' })).success).toBe(false);
  });

  it('rejects impossible, future, underage, and over-age birth dates', () => {
    expect(completeSchema.safeParse(validComplete({ birthDate: '2026-02-29' })).success).toBe(
      false,
    );
    expect(completeSchema.safeParse(validComplete({ birthDate: '2004-02-29' })).success).toBe(true);
    expect(completeSchema.safeParse(validComplete({ birthDate: '2026-06-16' })).success).toBe(
      false,
    );
    expect(completeSchema.safeParse(validComplete({ birthDate: '2008-06-16' })).success).toBe(
      false,
    );
    expect(completeSchema.safeParse(validComplete({ birthDate: '2008-06-15' })).success).toBe(true);
    expect(completeSchema.safeParse(validComplete({ birthDate: '1926-06-15' })).success).toBe(true);
    expect(completeSchema.safeParse(validComplete({ birthDate: '1925-06-15' })).success).toBe(
      false,
    );
  });

  it('enforces work experience cross-field limits including zero', () => {
    const adult = validComplete({ birthDate: '2008-06-15', workExperience: 3 });
    expect(completeSchema.safeParse(adult).success).toBe(true);
    expect(
      completeSchema.safeParse(validComplete({ birthDate: '2008-06-15', workExperience: 4 }))
        .success,
    ).toBe(false);
    expect(completeSchema.safeParse(validComplete({ workExperience: '' })).success).toBe(false);
  });

  it('validates every employment and company combination', () => {
    expect(
      completeSchema.safeParse(validComplete({ employmentType: 'employed', companyName: '' }))
        .success,
    ).toBe(false);
    expect(
      completeSchema.safeParse(
        validComplete({ employmentType: 'selfEmployed', companyName: 'Studio' }),
      ).success,
    ).toBe(true);
    expect(
      completeSchema.safeParse(validComplete({ employmentType: 'freelancer', companyName: '' }))
        .success,
    ).toBe(true);
    expect(
      completeSchema.safeParse(
        validComplete({ employmentType: 'freelancer', companyName: 'Solo' }),
      ).success,
    ).toBe(true);
    expect(
      completeSchema.safeParse(validComplete({ employmentType: 'unemployed', companyName: null }))
        .success,
    ).toBe(true);
    expect(
      completeSchema.safeParse(
        validComplete({ employmentType: 'student', companyName: 'Campus Co' }),
      ).success,
    ).toBe(false);
  });

  it('enforces optional address and website rules', () => {
    expect(completeSchema.safeParse(validComplete({ address: '' })).success).toBe(true);
    expect(completeSchema.parse(validComplete({ address: '' })).address).toBeNull();
    expect(completeSchema.safeParse(validComplete({ address: 'short' })).success).toBe(false);
    expect(
      completeSchema.safeParse(validComplete({ address: 'A'.repeat(10) })).success,
    ).toBe(true);
    expect(
      completeSchema.safeParse(validComplete({ website: 'https://example.com/path' })).success,
    ).toBe(true);
    expect(completeSchema.safeParse(validComplete({ website: 'javascript:alert(1)' })).success).toBe(
      false,
    );
    expect(
      completeSchema.safeParse(validComplete({ website: 'https://user:pass@example.com' })).success,
    ).toBe(false);
    expect(completeSchema.safeParse(validComplete({ website: 'ftp://example.com' })).success).toBe(
      false,
    );
  });

  it('rejects skill overflow, invalid labels, and over-long biographies', () => {
    expect(
      completeSchema.safeParse(
        validComplete({ skills: Array.from({ length: PROFILE_SKILLS_MAX_COUNT + 1 }, (_, i) => `S${i}`) }),
      ).success,
    ).toBe(false);
    expect(completeSchema.safeParse(validComplete({ skills: ['<script>'] })).success).toBe(false);
    expect(
      completeSchema.safeParse(validComplete({ biography: 'x'.repeat(PROFILE_BIOGRAPHY_MAX) }))
        .success,
    ).toBe(true);
    expect(
      completeSchema.safeParse(validComplete({ biography: 'x'.repeat(PROFILE_BIOGRAPHY_MAX + 1) }))
        .success,
    ).toBe(false);
    expect(completeSchema.parse(validComplete({ biography: 'line1\nline2' })).biography).toBe(
      'line1\nline2',
    );
  });

  it('requires a real boolean true for terms and rejects unknown fields', () => {
    expect(completeSchema.safeParse(validComplete({ termsAcceptance: false })).success).toBe(false);
    expect(completeSchema.safeParse(validComplete({ termsAcceptance: 'false' })).success).toBe(
      false,
    );
    expect(completeSchema.safeParse(validComplete({ termsAcceptance: 'true' })).success).toBe(
      false,
    );
    const unknown = completeSchema.safeParse(validComplete({ userId: 'abc', email: 'a@b.c' }));
    expect(unknown.success).toBe(false);
    expect(PROFILE_MESSAGES.termsRequired.length).toBeGreaterThan(0);
  });
});

describe('update and merge schemas', () => {
  it('distinguishes omitted optional fields from explicit clearing', () => {
    const omitted = updateSchema.parse({ biography: undefined });
    expect('biography' in omitted ? omitted.biography : 'missing').toBeUndefined();
    expect(updateSchema.parse({ address: '' }).address).toBeNull();
    expect(updateSchema.parse({ website: null }).website).toBeNull();
  });

  it('rejects unknown fields on patch payloads', () => {
    expect(updateSchema.safeParse({ termsVersion: '2026-01' }).success).toBe(false);
    expect(updateSchema.safeParse({ storageKey: 'x' }).success).toBe(false);
  });

  it('revalidates merged profile so partial updates cannot bypass cross-field rules', () => {
    const current = mergedSchema.parse({
      fullName: 'Ava Chen',
      mobile: '+989123456789',
      nationalId: VALID_NATIONAL_ID,
      birthDate: '1990-06-15',
      workExperience: 5,
      employmentType: 'employed',
      companyName: 'DevLab',
      skills: ['TypeScript'],
    });
    const patch = updateSchema.parse({ employmentType: 'student' });
    const merged = mergeProfileUpdate(current, patch);
    expect(mergedSchema.safeParse(merged).success).toBe(false);

    const cleared = mergeProfileUpdate(
      current,
      updateSchema.parse({ employmentType: 'student', companyName: null }),
    );
    expect(mergedSchema.safeParse(cleared).success).toBe(true);
  });
});
