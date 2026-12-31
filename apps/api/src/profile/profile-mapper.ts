import type { User, UserProfile } from '@devlab/database';
import type { CurrentProfileResponse, ProfileRecord } from '@devlab/contracts';
import { PROFILE_TERMS_VERSION } from '@devlab/contracts';

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function iso(value: Date): string {
  return value.toISOString();
}

export function toProfileRecord(profile: UserProfile, user: User): ProfileRecord {
  return {
    fullName: user.name,
    mobile: profile.mobileNormalized,
    nationalId: profile.nationalId,
    birthDate: dateOnly(profile.birthDate),
    workExperience: profile.workExperience,
    address: profile.address,
    website: profile.website,
    employmentType: profile.employmentType,
    companyName: profile.companyName,
    skills: profile.skills,
    biography: profile.biography,
    profileImage: profile.profileImageStorageKey
      ? {
          mimeType: profile.profileImageMimeType ?? 'application/octet-stream',
          byteSize: profile.profileImageByteSize ?? 0,
          width: profile.profileImageWidth,
          height: profile.profileImageHeight,
          originalFilename: profile.profileImageOriginalName,
        }
      : null,
    resume: profile.resumeStorageKey
      ? {
          mimeType: profile.resumeMimeType ?? 'application/pdf',
          byteSize: profile.resumeByteSize ?? 0,
          width: null,
          height: null,
          originalFilename: profile.resumeOriginalName,
        }
      : null,
    termsAcceptedAt: iso(profile.termsAcceptedAt),
    termsVersion: profile.termsVersion,
    createdAt: iso(profile.createdAt),
    updatedAt: iso(profile.updatedAt),
  };
}

export function toCurrentProfileResponse(user: User, profile: UserProfile | null): CurrentProfileResponse {
  return {
    account: {
      email: user.email,
      accountMobile: user.mobile,
      name: user.name,
    },
    profile: profile ? toProfileRecord(profile, user) : null,
    termsVersion: PROFILE_TERMS_VERSION,
    termsAcceptanceRequired: !profile || profile.termsVersion !== PROFILE_TERMS_VERSION,
  };
}

export function isoDateToUtcDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
