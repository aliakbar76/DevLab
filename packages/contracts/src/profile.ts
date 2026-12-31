import { z } from 'zod';
import {
  EMPLOYMENT_TYPES,
  EMPLOYMENT_TYPES_FORBIDDING_COMPANY,
  EMPLOYMENT_TYPES_REQUIRING_COMPANY,
  PROFILE_ADDRESS_MAX,
  PROFILE_ADDRESS_MIN,
  PROFILE_AVAILABILITY_FIELDS,
  PROFILE_BIOGRAPHY_MAX,
  PROFILE_COMPANY_NAME_MAX,
  PROFILE_COMPANY_NAME_MIN,
  PROFILE_FILE_ACTIONS,
  PROFILE_FULL_NAME_MAX,
  PROFILE_FULL_NAME_MIN,
  PROFILE_MAX_AGE,
  PROFILE_MESSAGES,
  PROFILE_MIN_AGE,
  PROFILE_MIN_WORKING_AGE,
  PROFILE_MOBILE_INPUT_MAX,
  PROFILE_SKILL_MAX,
  PROFILE_SKILLS_MAX_COUNT,
  PROFILE_SKILLS_MIN_COUNT,
  PROFILE_TERMS_VERSION,
  PROFILE_WEBSITE_MAX,
  PROFILE_WORK_EXPERIENCE_MAX,
  PROFILE_WORK_EXPERIENCE_MIN,
  type EmploymentType,
} from './profile-policy.js';
import {
  ageOnDate,
  compareIsoDates,
  currentProfileDate,
  isAllowedFullName,
  isAllowedSkill,
  isRealIsoDate,
  isStructurallyValidNationalId,
  normalizeBirthDateInput,
  normalizeIranianMobile,
  normalizeNationalId,
  normalizeSkills,
  parseOptionalHttpUrl,
  parseWorkExperience,
  trimToNull,
} from './profile-normalize.js';

export type ProfileSchemaOptions = {
  today?: string;
};

function issue(ctx: z.RefinementCtx, path: (string | number)[], message: string) {
  ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
}

export const employmentTypeSchema = z.enum(EMPLOYMENT_TYPES);

export const profileFileActionSchema = z.enum(PROFILE_FILE_ACTIONS);

const optionalText = z.union([z.string(), z.null()]).optional();

function requiredNormalizedString(
  normalize: (value: string) => string,
  validate: (value: string, ctx: z.RefinementCtx) => void,
) {
  return z.string().transform(normalize).superRefine(validate);
}

export function createProfileFieldSchemas(options: ProfileSchemaOptions = {}) {
  const today = options.today ?? currentProfileDate();

  const fullNameSchema = requiredNormalizedString(
    (value) => value.trim(),
    (value, ctx) => {
      if (value.length < PROFILE_FULL_NAME_MIN || value.length > PROFILE_FULL_NAME_MAX) {
        issue(ctx, [], PROFILE_MESSAGES.fullNameLength);
        return;
      }
      if (!isAllowedFullName(value)) {
        issue(ctx, [], PROFILE_MESSAGES.fullNameCharset);
      }
    },
  );

  const mobileSchema = z
    .string()
    .max(PROFILE_MOBILE_INPUT_MAX)
    .transform((value) => normalizeIranianMobile(value))
    .superRefine((value, ctx) => {
      if (!value) {
        issue(ctx, [], PROFILE_MESSAGES.mobileInvalid);
      }
    })
    .transform((value) => value as string);

  const nationalIdSchema = requiredNormalizedString(normalizeNationalId, (value, ctx) => {
    if (!isStructurallyValidNationalId(value)) {
      issue(ctx, [], PROFILE_MESSAGES.nationalIdInvalid);
    }
  });

  const birthDateSchema = requiredNormalizedString(normalizeBirthDateInput, (value, ctx) => {
    if (!isRealIsoDate(value)) {
      issue(ctx, [], PROFILE_MESSAGES.birthDateInvalid);
      return;
    }
    if (compareIsoDates(value, today) > 0) {
      issue(ctx, [], PROFILE_MESSAGES.birthDateFuture);
      return;
    }
    const age = ageOnDate(value, today);
    if (age < PROFILE_MIN_AGE || age > PROFILE_MAX_AGE) {
      issue(ctx, [], PROFILE_MESSAGES.birthDateAge);
    }
  });

  const workExperienceSchema = z.unknown().transform((value, ctx) => {
    const parsed = parseWorkExperience(value);
    if (
      parsed === null ||
      parsed < PROFILE_WORK_EXPERIENCE_MIN ||
      parsed > PROFILE_WORK_EXPERIENCE_MAX
    ) {
      issue(ctx, [], PROFILE_MESSAGES.workExperienceInvalid);
      return z.NEVER;
    }
    return parsed;
  });

  const addressSchema = optionalText.transform((value) => {
    if (value === undefined) {
      return undefined;
    }
    return trimToNull(value);
  }).superRefine((value, ctx) => {
    if (value === undefined || value === null) {
      return;
    }
    if (value.length < PROFILE_ADDRESS_MIN || value.length > PROFILE_ADDRESS_MAX) {
      issue(ctx, [], PROFILE_MESSAGES.addressLength);
    }
  });

  const websiteSchema = optionalText.transform((value, ctx) => {
    if (value === undefined) {
      return undefined;
    }
    const trimmed = trimToNull(value);
    if (trimmed === null) {
      return null;
    }
    if (trimmed.length > PROFILE_WEBSITE_MAX) {
      issue(ctx, [], PROFILE_MESSAGES.websiteInvalid);
      return z.NEVER;
    }
    const parsed = parseOptionalHttpUrl(trimmed);
    if (!parsed) {
      issue(ctx, [], PROFILE_MESSAGES.websiteInvalid);
      return z.NEVER;
    }
    return parsed;
  });

  const companyNameSchema = optionalText.transform((value) => {
    if (value === undefined) {
      return undefined;
    }
    return trimToNull(value);
  });

  const skillItemSchema = z
    .string()
    .transform((value) => value.trim().replace(/\s+/g, ' '))
    .superRefine((value, ctx) => {
      if (value.length < 1 || value.length > PROFILE_SKILL_MAX) {
        issue(ctx, [], PROFILE_MESSAGES.skillLength);
        return;
      }
      if (!isAllowedSkill(value)) {
        issue(ctx, [], PROFILE_MESSAGES.skillCharset);
      }
    });

  const skillsSchema = z
    .array(skillItemSchema)
    .transform((values) => normalizeSkills(values))
    .superRefine((values, ctx) => {
      if (values.length < PROFILE_SKILLS_MIN_COUNT || values.length > PROFILE_SKILLS_MAX_COUNT) {
        issue(ctx, [], PROFILE_MESSAGES.skillsRequired);
      }
    });

  const biographySchema = optionalText.transform((value) => {
    if (value === undefined) {
      return undefined;
    }
    if (value === null) {
      return null;
    }
    const trimmedEnds = value.replace(/^\s+|\s+$/g, '');
    return trimmedEnds.length === 0 ? null : trimmedEnds;
  }).superRefine((value, ctx) => {
    if (value === undefined || value === null) {
      return;
    }
    if (value.length > PROFILE_BIOGRAPHY_MAX) {
      issue(ctx, [], PROFILE_MESSAGES.biographyLength);
    }
  });

  return {
    today,
    fullNameSchema,
    mobileSchema,
    nationalIdSchema,
    birthDateSchema,
    workExperienceSchema,
    addressSchema,
    websiteSchema,
    companyNameSchema,
    skillsSchema,
    biographySchema,
  };
}

function refineCompanyAndExperience(
  value: {
    employmentType: EmploymentType;
    companyName?: string | null;
    birthDate: string;
    workExperience: number;
  },
  ctx: z.RefinementCtx,
  today: string,
) {
  const company = value.companyName ?? null;
  if (EMPLOYMENT_TYPES_REQUIRING_COMPANY.has(value.employmentType)) {
    if (!company) {
      issue(ctx, ['companyName'], PROFILE_MESSAGES.companyNameRequired);
    } else if (
      company.length < PROFILE_COMPANY_NAME_MIN ||
      company.length > PROFILE_COMPANY_NAME_MAX
    ) {
      issue(ctx, ['companyName'], PROFILE_MESSAGES.companyNameLength);
    }
  } else if (EMPLOYMENT_TYPES_FORBIDDING_COMPANY.has(value.employmentType)) {
    if (company) {
      issue(ctx, ['companyName'], PROFILE_MESSAGES.companyNameForbidden);
    }
  } else if (company) {
    if (company.length < PROFILE_COMPANY_NAME_MIN || company.length > PROFILE_COMPANY_NAME_MAX) {
      issue(ctx, ['companyName'], PROFILE_MESSAGES.companyNameLength);
    }
  }

  const age = ageOnDate(value.birthDate, today);
  if (value.workExperience > age - PROFILE_MIN_WORKING_AGE) {
    issue(ctx, ['workExperience'], PROFILE_MESSAGES.workExperienceAge);
  }
}

const termsTrueSchema = z.boolean().refine((value) => value === true, {
  message: PROFILE_MESSAGES.termsRequired,
});

export function createCompleteProfileSchema(options: ProfileSchemaOptions = {}) {
  const fields = createProfileFieldSchemas(options);
  return z
    .object({
      fullName: fields.fullNameSchema,
      mobile: fields.mobileSchema,
      nationalId: fields.nationalIdSchema,
      birthDate: fields.birthDateSchema,
      workExperience: fields.workExperienceSchema,
      address: fields.addressSchema,
      website: fields.websiteSchema,
      employmentType: employmentTypeSchema,
      companyName: fields.companyNameSchema,
      skills: fields.skillsSchema,
      biography: fields.biographySchema,
      termsAcceptance: termsTrueSchema,
      profileImageAction: profileFileActionSchema.optional(),
      resumeAction: profileFileActionSchema.optional(),
    })
    .strict()
    .superRefine((value, ctx) => {
      refineCompanyAndExperience(
        {
          employmentType: value.employmentType,
          companyName: value.companyName ?? null,
          birthDate: value.birthDate,
          workExperience: value.workExperience,
        },
        ctx,
        fields.today,
      );
    });
}

export function createMergedProfileSchema(options: ProfileSchemaOptions = {}) {
  const fields = createProfileFieldSchemas(options);
  return z
    .object({
      fullName: fields.fullNameSchema,
      mobile: fields.mobileSchema,
      nationalId: fields.nationalIdSchema,
      birthDate: fields.birthDateSchema,
      workExperience: fields.workExperienceSchema,
      address: fields.addressSchema,
      website: fields.websiteSchema,
      employmentType: employmentTypeSchema,
      companyName: fields.companyNameSchema,
      skills: fields.skillsSchema,
      biography: fields.biographySchema,
    })
    .strict()
    .superRefine((value, ctx) => {
      refineCompanyAndExperience(
        {
          employmentType: value.employmentType,
          companyName: value.companyName ?? null,
          birthDate: value.birthDate,
          workExperience: value.workExperience,
        },
        ctx,
        fields.today,
      );
    });
}

export function createUpdateProfileSchema(options: ProfileSchemaOptions = {}) {
  const fields = createProfileFieldSchemas(options);
  return z
    .object({
      fullName: fields.fullNameSchema.optional(),
      mobile: fields.mobileSchema.optional(),
      nationalId: fields.nationalIdSchema.optional(),
      birthDate: fields.birthDateSchema.optional(),
      workExperience: fields.workExperienceSchema.optional(),
      address: fields.addressSchema,
      website: fields.websiteSchema,
      employmentType: employmentTypeSchema.optional(),
      companyName: fields.companyNameSchema,
      skills: fields.skillsSchema.optional(),
      biography: fields.biographySchema,
      termsAcceptance: termsTrueSchema.optional(),
      profileImageAction: profileFileActionSchema.optional(),
      resumeAction: profileFileActionSchema.optional(),
    })
    .strict();
}

export const completeProfileSchema = createCompleteProfileSchema();
export const updateProfileSchema = createUpdateProfileSchema();
export const mergedProfileSchema = createMergedProfileSchema();

export type CompleteProfileInput = z.input<typeof completeProfileSchema>;
export type CompleteProfileOutput = z.output<typeof completeProfileSchema>;
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
export type UpdateProfileOutput = z.output<typeof updateProfileSchema>;
export type MergedProfileOutput = z.output<typeof mergedProfileSchema>;

export const profileFileMetaSchema = z.object({
  mimeType: z.string(),
  byteSize: z.number().int().nonnegative(),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  originalFilename: z.string().nullable(),
});

export const profileRecordSchema = z.object({
  fullName: z.string(),
  mobile: z.string(),
  nationalId: z.string(),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  workExperience: z.number().int(),
  address: z.string().nullable(),
  website: z.string().nullable(),
  employmentType: employmentTypeSchema,
  companyName: z.string().nullable(),
  skills: z.array(z.string()),
  biography: z.string().nullable(),
  profileImage: profileFileMetaSchema.nullable(),
  resume: profileFileMetaSchema.nullable(),
  termsAcceptedAt: z.string().datetime(),
  termsVersion: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export const currentProfileResponseSchema = z.object({
  account: z.object({
    email: z.string().email().max(254),
    accountMobile: z.string().nullable(),
    name: z.string(),
  }),
  profile: profileRecordSchema.nullable(),
  termsVersion: z.literal(PROFILE_TERMS_VERSION),
  termsAcceptanceRequired: z.boolean(),
});

export type ProfileRecord = z.infer<typeof profileRecordSchema>;
export type CurrentProfileResponse = z.infer<typeof currentProfileResponseSchema>;

export const profileAvailabilityQuerySchema = z
  .object({
    field: z.enum(PROFILE_AVAILABILITY_FIELDS),
    value: z.string().min(1).max(32),
  })
  .strict();

export const profileAvailabilityResponseSchema = z.object({
  field: z.enum(PROFILE_AVAILABILITY_FIELDS),
  available: z.boolean(),
});

export type ProfileAvailabilityQuery = z.infer<typeof profileAvailabilityQuerySchema>;
export type ProfileAvailabilityResponse = z.infer<typeof profileAvailabilityResponseSchema>;

export const profileFieldErrorSchema = z.object({
  path: z.string(),
  code: z.string(),
  message: z.string(),
  params: z
    .object({
      min: z.union([z.string(), z.number()]).optional(),
      max: z.union([z.string(), z.number()]).optional(),
      path: z.string().optional(),
    })
    .optional(),
});

export const profileErrorResponseSchema = z.object({
  statusCode: z.number().int(),
  code: z.string(),
  message: z.string(),
  requestId: z.string().min(1).optional(),
  fieldErrors: z.array(profileFieldErrorSchema).optional(),
});

export type ProfileFieldError = z.infer<typeof profileFieldErrorSchema>;
export type ProfileErrorResponse = z.infer<typeof profileErrorResponseSchema>;

export function mergeProfileUpdate(
  current: MergedProfileOutput,
  patch: UpdateProfileOutput,
): Record<string, unknown> {
  return {
    fullName: patch.fullName ?? current.fullName,
    mobile: patch.mobile ?? current.mobile,
    nationalId: patch.nationalId ?? current.nationalId,
    birthDate: patch.birthDate ?? current.birthDate,
    workExperience: patch.workExperience ?? current.workExperience,
    address: patch.address !== undefined ? patch.address : current.address,
    website: patch.website !== undefined ? patch.website : current.website,
    employmentType: patch.employmentType ?? current.employmentType,
    companyName: patch.companyName !== undefined ? patch.companyName : current.companyName,
    skills: patch.skills ?? current.skills,
    biography: patch.biography !== undefined ? patch.biography : current.biography,
  };
}
