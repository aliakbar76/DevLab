/** Central profile limits, enums, codes, and user-facing messages. */

export const PROFILE_TIME_ZONE = 'Asia/Tehran';

export const PROFILE_TERMS_VERSION = '2026-01';

export const PROFILE_FULL_NAME_MIN = 2;
export const PROFILE_FULL_NAME_MAX = 100;

export const PROFILE_EMAIL_MAX = 254;

export const PROFILE_MOBILE_INPUT_MAX = 32;
export const PROFILE_MOBILE_CANONICAL_PATTERN = /^\+989\d{9}$/;

export const PROFILE_NATIONAL_ID_LENGTH = 10;

export const PROFILE_MIN_AGE = 18;
export const PROFILE_MAX_AGE = 100;
export const PROFILE_MIN_WORKING_AGE = 15;

export const PROFILE_WORK_EXPERIENCE_MIN = 0;
export const PROFILE_WORK_EXPERIENCE_MAX = 80;

export const PROFILE_ADDRESS_MIN = 10;
export const PROFILE_ADDRESS_MAX = 500;

export const PROFILE_WEBSITE_MAX = 2048;

export const PROFILE_COMPANY_NAME_MIN = 2;
export const PROFILE_COMPANY_NAME_MAX = 150;

export const PROFILE_SKILL_MIN = 1;
export const PROFILE_SKILL_MAX = 50;
export const PROFILE_SKILLS_MIN_COUNT = 1;
export const PROFILE_SKILLS_MAX_COUNT = 20;

export const PROFILE_BIOGRAPHY_MAX = 2000;

export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const PROFILE_IMAGE_MAX_DIMENSION = 4096;
export const PROFILE_IMAGE_MAX_PIXELS =
  PROFILE_IMAGE_MAX_DIMENSION * PROFILE_IMAGE_MAX_DIMENSION;
export const PROFILE_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const PROFILE_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export const PROFILE_RESUME_MAX_BYTES = 10 * 1024 * 1024;
export const PROFILE_RESUME_MIME_TYPES = ['application/pdf'] as const;
export const PROFILE_RESUME_EXTENSIONS = ['.pdf'] as const;

export const PROFILE_MULTIPART_MAX_FIELDS = 24;
export const PROFILE_MULTIPART_MAX_FILES = 2;
export const PROFILE_MULTIPART_MAX_PARTS = 26;
/** Image + resume + multipart overhead. */
export const PROFILE_MULTIPART_MAX_BYTES =
  PROFILE_IMAGE_MAX_BYTES + PROFILE_RESUME_MAX_BYTES + 256 * 1024;

export const EMPLOYMENT_TYPES = [
  'employed',
  'selfEmployed',
  'freelancer',
  'unemployed',
  'student',
] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const EMPLOYMENT_TYPES_REQUIRING_COMPANY: ReadonlySet<EmploymentType> = new Set([
  'employed',
  'selfEmployed',
]);

export const EMPLOYMENT_TYPES_FORBIDDING_COMPANY: ReadonlySet<EmploymentType> = new Set([
  'unemployed',
  'student',
]);

export const PROFILE_FILE_ACTIONS = ['retain', 'replace', 'remove'] as const;
export type ProfileFileAction = (typeof PROFILE_FILE_ACTIONS)[number];

export const PROFILE_AVAILABILITY_FIELDS = ['nationalId', 'mobile'] as const;
export type ProfileAvailabilityField = (typeof PROFILE_AVAILABILITY_FIELDS)[number];

export const PROFILE_ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  PROFILE_NOT_FOUND: 'PROFILE_NOT_FOUND',
  PROFILE_ALREADY_EXISTS: 'PROFILE_ALREADY_EXISTS',
  NATIONAL_ID_TAKEN: 'NATIONAL_ID_TAKEN',
  PROFILE_MOBILE_TAKEN: 'PROFILE_MOBILE_TAKEN',
  TERMS_ACCEPTANCE_REQUIRED: 'TERMS_ACCEPTANCE_REQUIRED',
  PROTECTED_FIELD: 'PROTECTED_FIELD',
  UPLOAD_REJECTED: 'UPLOAD_REJECTED',
} as const;

export type ProfileErrorCode = (typeof PROFILE_ERROR_CODES)[keyof typeof PROFILE_ERROR_CODES];

export const PROFILE_MESSAGES = {
  fullNameRequired: 'Enter your full name',
  fullNameLength: `Full name must be ${PROFILE_FULL_NAME_MIN}–${PROFILE_FULL_NAME_MAX} characters`,
  fullNameCharset: 'Full name contains unsupported characters',
  mobileRequired: 'Enter an Iranian mobile number',
  mobileInvalid: 'Enter a valid Iranian mobile number',
  nationalIdRequired: 'Enter a national ID',
  nationalIdInvalid: 'Enter a structurally valid 10-digit national ID',
  birthDateRequired: 'Enter a birth date',
  birthDateInvalid: 'Enter a real calendar date as YYYY-MM-DD',
  birthDateFuture: 'Birth date cannot be in the future',
  birthDateAge: `Age must be between ${PROFILE_MIN_AGE} and ${PROFILE_MAX_AGE}`,
  workExperienceRequired: 'Enter years of work experience',
  workExperienceInvalid: `Work experience must be a whole number from ${PROFILE_WORK_EXPERIENCE_MIN} to ${PROFILE_WORK_EXPERIENCE_MAX}`,
  workExperienceAge: `Work experience cannot exceed age minus ${PROFILE_MIN_WORKING_AGE}`,
  addressLength: `Address must be ${PROFILE_ADDRESS_MIN}–${PROFILE_ADDRESS_MAX} characters`,
  websiteInvalid: 'Enter an absolute http or https URL without credentials',
  employmentTypeRequired: 'Select an employment type',
  companyNameRequired: 'Company name is required for this employment type',
  companyNameLength: `Company name must be ${PROFILE_COMPANY_NAME_MIN}–${PROFILE_COMPANY_NAME_MAX} characters`,
  companyNameForbidden: 'Company name must be empty for this employment type',
  skillsRequired: `Add between ${PROFILE_SKILLS_MIN_COUNT} and ${PROFILE_SKILLS_MAX_COUNT} skills`,
  skillLength: `Each skill must be ${PROFILE_SKILL_MIN}–${PROFILE_SKILL_MAX} characters`,
  skillCharset: 'Skill contains unsupported characters',
  biographyLength: `Biography must be at most ${PROFILE_BIOGRAPHY_MAX} characters`,
  termsRequired: 'You must accept the current terms to complete your profile',
  unknownField: 'Unknown or protected field',
  nationalIdTaken: 'This national ID is already in use',
  mobileTaken: 'This mobile number is already in use',
  profileExists: 'A profile already exists for this account',
  profileMissing: 'Complete your profile first',
  imageInvalid: 'Profile image must be a JPEG, PNG, or WebP file up to 5 MiB and 4096×4096',
  resumeInvalid: 'Resume must be a PDF file up to 10 MiB',
  uploadRejected: 'The uploaded file was rejected',
} as const;

export const PROFILE_PROTECTED_FIELDS = [
  'userId',
  'id',
  'role',
  'isAdmin',
  'email',
  'emailNormalized',
  'accountMobile',
  'emailVerified',
  'mobileVerified',
  'storageKey',
  'profileImageStorageKey',
  'resumeStorageKey',
  'termsAcceptedAt',
  'termsVersion',
  'createdAt',
  'updatedAt',
] as const;
