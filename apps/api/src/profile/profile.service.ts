import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { userNotFoundException } from '../errors/domain-errors';
import {
  PROFILE_MESSAGES,
  PROFILE_TERMS_VERSION,
  createCompleteProfileSchema,
  createMergedProfileSchema,
  createUpdateProfileSchema,
  mergeProfileUpdate,
  normalizeIranianMobile,
  normalizeNationalId,
  isStructurallyValidNationalId,
  type CompleteProfileOutput,
  type CurrentProfileResponse,
  type MergedProfileOutput,
  type ProfileAvailabilityField,
  type ProfileFileAction,
} from '@devlab/contracts';
import { Prisma, type UserProfile } from '@devlab/database';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileClock } from './profile-clock';
import {
  fieldValidationException,
  profileExistsException,
  profileMissingException,
  uniquenessException,
  validationException,
  zodFieldErrors,
} from './profile-errors';
import { inspectAndReencodeProfileImage } from './profile-image';
import { isoDateToUtcDate, toCurrentProfileResponse } from './profile-mapper';
import { inspectResumePdf } from './profile-pdf';
import type { ParsedProfileRequest } from './profile-request';
import { ProfileStorageService } from './profile-storage';

type FileMutation = {
  imageKey: string | null;
  imageMime: string | null;
  imageSize: number | null;
  imageWidth: number | null;
  imageHeight: number | null;
  imageName: string | null;
  resumeKey: string | null;
  resumeMime: string | null;
  resumeSize: number | null;
  resumeName: string | null;
  stagedKeys: string[];
  deleteAfterSuccess: string[];
};

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ProfileStorageService,
    private readonly clock: ProfileClock,
  ) {}

  async getCurrent(userId: string): Promise<CurrentProfileResponse> {
    const user = await this.requireUser(userId);
    const profile = await this.prisma.userProfile.findUnique({ where: { userId } });
    return toCurrentProfileResponse(user, profile);
  }

  async complete(userId: string, request: ParsedProfileRequest): Promise<CurrentProfileResponse> {
    const existing = await this.prisma.userProfile.findUnique({ where: { userId } });
    if (existing) {
      throw profileExistsException();
    }

    const schema = createCompleteProfileSchema({ today: this.clock.today() });
    const parsed = schema.safeParse(request.payload);
    if (!parsed.success) {
      throw validationException(zodFieldErrors(parsed.error));
    }

    await this.assertUnique(userId, parsed.data.nationalId, parsed.data.mobile);
    const files = await this.stageFiles(userId, request, null, parsed.data.profileImageAction, parsed.data.resumeAction);

    try {
      const saved = await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { name: parsed.data.fullName },
        });
        return tx.userProfile.create({
          data: {
            userId,
            ...this.toPersistence(parsed.data, files),
            termsAcceptedAt: this.clock.now(),
            termsVersion: PROFILE_TERMS_VERSION,
          },
        });
      });
      await this.cleanup(files.deleteAfterSuccess);
      const user = await this.requireUser(userId);
      return toCurrentProfileResponse(user, saved);
    } catch (error) {
      await this.cleanup(files.stagedKeys);
      this.rethrowWriteError(error);
    }
  }

  async update(userId: string, request: ParsedProfileRequest): Promise<CurrentProfileResponse> {
    const current = await this.prisma.userProfile.findUnique({ where: { userId } });
    if (!current) {
      throw profileMissingException();
    }
    const user = await this.requireUser(userId);
    const today = this.clock.today();
    const patchSchema = createUpdateProfileSchema({ today });
    const parsedPatch = patchSchema.safeParse(request.payload);
    if (!parsedPatch.success) {
      throw validationException(zodFieldErrors(parsedPatch.error));
    }

    const mergedInput = mergeProfileUpdate(this.toMerged(current, user.name), parsedPatch.data);
    const mergedSchema = createMergedProfileSchema({ today });
    const merged = mergedSchema.safeParse(mergedInput);
    if (!merged.success) {
      throw validationException(zodFieldErrors(merged.error));
    }

    const termsRequired = current.termsVersion !== PROFILE_TERMS_VERSION;
    if (termsRequired && parsedPatch.data.termsAcceptance !== true) {
      throw fieldValidationException(
        'termsAcceptance',
        PROFILE_MESSAGES.termsRequired,
        'TERMS_ACCEPTANCE_REQUIRED',
      );
    }

    await this.assertUnique(userId, merged.data.nationalId, merged.data.mobile);
    const files = await this.stageFiles(
      userId,
      request,
      current,
      parsedPatch.data.profileImageAction,
      parsedPatch.data.resumeAction,
    );

    try {
      const saved = await this.prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: userId },
          data: { name: merged.data.fullName },
        });
        return tx.userProfile.update({
          where: { userId },
          data: {
            ...this.toPersistence(merged.data, files),
            ...(termsRequired || parsedPatch.data.termsAcceptance === true
              ? { termsAcceptedAt: this.clock.now(), termsVersion: PROFILE_TERMS_VERSION }
              : {}),
          },
        });
      });
      await this.cleanup(files.deleteAfterSuccess);
      const freshUser = await this.requireUser(userId);
      return toCurrentProfileResponse(freshUser, saved);
    } catch (error) {
      await this.cleanup(files.stagedKeys);
      this.rethrowWriteError(error);
    }
  }

  async availability(
    userId: string,
    field: ProfileAvailabilityField,
    rawValue: string,
  ): Promise<{ field: ProfileAvailabilityField; available: boolean }> {
    if (field === 'nationalId') {
      const nationalId = normalizeNationalId(rawValue);
      if (!isStructurallyValidNationalId(nationalId)) {
        throw fieldValidationException('nationalId', PROFILE_MESSAGES.nationalIdInvalid, 'VALIDATION_ERROR');
      }
      const found = await this.prisma.userProfile.findUnique({ where: { nationalId } });
      return { field, available: !found || found.userId === userId };
    }

    const mobile = normalizeIranianMobile(rawValue);
    if (!mobile) {
      throw fieldValidationException('mobile', PROFILE_MESSAGES.mobileInvalid, 'VALIDATION_ERROR');
    }
    const found = await this.prisma.userProfile.findUnique({ where: { mobileNormalized: mobile } });
    return { field, available: !found || found.userId === userId };
  }

  async readOwnedFile(userId: string, kind: 'image' | 'resume') {
    const profile = await this.prisma.userProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw profileMissingException();
    }
    if (kind === 'image') {
      if (!profile.profileImageStorageKey) {
        throw new NotFoundException({ statusCode: 404, code: 'PROFILE_NOT_FOUND', message: 'File not found' });
      }
      return {
        bytes: await this.storage.read(profile.profileImageStorageKey),
        mimeType: profile.profileImageMimeType ?? 'application/octet-stream',
        filename: profile.profileImageOriginalName ?? 'profile-image',
        disposition: 'inline' as const,
      };
    }
    if (!profile.resumeStorageKey) {
      throw new NotFoundException({ statusCode: 404, code: 'PROFILE_NOT_FOUND', message: 'File not found' });
    }
    return {
      bytes: await this.storage.read(profile.resumeStorageKey),
      mimeType: 'application/pdf',
      filename: profile.resumeOriginalName ?? 'resume.pdf',
      disposition: 'attachment' as const,
    };
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw userNotFoundException();
    }
    return user;
  }

  private toMerged(profile: UserProfile, fullName: string): MergedProfileOutput {
    return {
      fullName,
      mobile: profile.mobileNormalized,
      nationalId: profile.nationalId,
      birthDate: profile.birthDate.toISOString().slice(0, 10),
      workExperience: profile.workExperience,
      address: profile.address,
      website: profile.website,
      employmentType: profile.employmentType,
      companyName: profile.companyName,
      skills: profile.skills,
      biography: profile.biography,
    };
  }

  private toPersistence(
    data: CompleteProfileOutput | MergedProfileOutput,
    files: FileMutation,
  ) {
    return {
      mobile: data.mobile,
      mobileNormalized: data.mobile,
      nationalId: data.nationalId,
      birthDate: isoDateToUtcDate(data.birthDate),
      workExperience: data.workExperience,
      address: data.address ?? null,
      website: data.website ?? null,
      employmentType: data.employmentType,
      companyName: data.companyName ?? null,
      skills: data.skills,
      biography: data.biography ?? null,
      profileImageStorageKey: files.imageKey,
      profileImageMimeType: files.imageMime,
      profileImageByteSize: files.imageSize,
      profileImageWidth: files.imageWidth,
      profileImageHeight: files.imageHeight,
      profileImageOriginalName: files.imageName,
      resumeStorageKey: files.resumeKey,
      resumeMimeType: files.resumeMime,
      resumeByteSize: files.resumeSize,
      resumeOriginalName: files.resumeName,
    };
  }

  private async assertUnique(userId: string, nationalId: string, mobile: string) {
    const [nationalOwner, mobileOwner] = await Promise.all([
      this.prisma.userProfile.findUnique({ where: { nationalId } }),
      this.prisma.userProfile.findUnique({ where: { mobileNormalized: mobile } }),
    ]);
    if (nationalOwner && nationalOwner.userId !== userId) {
      throw uniquenessException('nationalId');
    }
    if (mobileOwner && mobileOwner.userId !== userId) {
      throw uniquenessException('mobile');
    }
  }

  private async stageFiles(
    userId: string,
    request: ParsedProfileRequest,
    current: UserProfile | null,
    imageAction: ProfileFileAction | undefined,
    resumeAction: ProfileFileAction | undefined,
  ): Promise<FileMutation> {
    const mutation: FileMutation = {
      imageKey: current?.profileImageStorageKey ?? null,
      imageMime: current?.profileImageMimeType ?? null,
      imageSize: current?.profileImageByteSize ?? null,
      imageWidth: current?.profileImageWidth ?? null,
      imageHeight: current?.profileImageHeight ?? null,
      imageName: current?.profileImageOriginalName ?? null,
      resumeKey: current?.resumeStorageKey ?? null,
      resumeMime: current?.resumeMimeType ?? null,
      resumeSize: current?.resumeByteSize ?? null,
      resumeName: current?.resumeOriginalName ?? null,
      stagedKeys: [],
      deleteAfterSuccess: [],
    };

    await this.applyImageMutation(userId, request, imageAction, mutation);
    await this.applyResumeMutation(userId, request, resumeAction, mutation);
    return mutation;
  }

  private async applyImageMutation(
    userId: string,
    request: ParsedProfileRequest,
    action: ProfileFileAction | undefined,
    mutation: FileMutation,
  ) {
    const upload = request.files.profileImage;
    const resolved = upload ? (action === 'remove' ? 'replace' : (action ?? 'replace')) : (action ?? 'retain');
    if (resolved === 'retain') {
      return;
    }
    if (resolved === 'remove') {
      if (mutation.imageKey) {
        mutation.deleteAfterSuccess.push(mutation.imageKey);
      }
      mutation.imageKey = null;
      mutation.imageMime = null;
      mutation.imageSize = null;
      mutation.imageWidth = null;
      mutation.imageHeight = null;
      mutation.imageName = null;
      return;
    }
    if (!upload) {
      throw fieldValidationException('profileImage', PROFILE_MESSAGES.imageInvalid, 'UPLOAD_REJECTED');
    }
    const inspected = await inspectAndReencodeProfileImage(upload.bytes, upload.mimetype, upload.filename);
    const key = this.storage.createStorageKey(userId, 'image', inspected.extension);
    await this.storage.write(key, inspected.bytes);
    mutation.stagedKeys.push(key);
    if (mutation.imageKey) {
      mutation.deleteAfterSuccess.push(mutation.imageKey);
    }
    mutation.imageKey = key;
    mutation.imageMime = inspected.mimeType;
    mutation.imageSize = inspected.bytes.length;
    mutation.imageWidth = inspected.width;
    mutation.imageHeight = inspected.height;
    mutation.imageName = sanitizeFilename(upload.filename);
  }

  private async applyResumeMutation(
    userId: string,
    request: ParsedProfileRequest,
    action: ProfileFileAction | undefined,
    mutation: FileMutation,
  ) {
    const upload = request.files.resume;
    const resolved = upload ? (action === 'remove' ? 'replace' : (action ?? 'replace')) : (action ?? 'retain');
    if (resolved === 'retain') {
      return;
    }
    if (resolved === 'remove') {
      if (mutation.resumeKey) {
        mutation.deleteAfterSuccess.push(mutation.resumeKey);
      }
      mutation.resumeKey = null;
      mutation.resumeMime = null;
      mutation.resumeSize = null;
      mutation.resumeName = null;
      return;
    }
    if (!upload) {
      throw fieldValidationException('resume', PROFILE_MESSAGES.resumeInvalid, 'UPLOAD_REJECTED');
    }
    const inspected = await inspectResumePdf(upload.bytes, upload.mimetype, upload.filename);
    const key = this.storage.createStorageKey(userId, 'resume', '.pdf');
    await this.storage.write(key, inspected.bytes);
    mutation.stagedKeys.push(key);
    if (mutation.resumeKey) {
      mutation.deleteAfterSuccess.push(mutation.resumeKey);
    }
    mutation.resumeKey = key;
    mutation.resumeMime = inspected.mimeType;
    mutation.resumeSize = inspected.bytes.length;
    mutation.resumeName = sanitizeFilename(upload.filename);
  }

  private async cleanup(keys: string[]) {
    await Promise.all(keys.map((key) => this.storage.delete(key)));
  }

  private rethrowWriteError(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const target = error.meta?.target;
      const joined = Array.isArray(target) ? target.join(',') : String(target ?? '');
      if (joined.includes('nationalId')) {
        throw uniquenessException('nationalId');
      }
      if (joined.includes('mobileNormalized')) {
        throw uniquenessException('mobile');
      }
      if (joined.includes('userId')) {
        throw profileExistsException();
      }
      throw new ConflictException({
        statusCode: 409,
        code: 'CONFLICT',
        message: 'A profile with these details already exists',
      });
    }
    throw error;
  }
}

function sanitizeFilename(filename: string): string {
  return filename.replace(/[/\\?%*:|"<>]/g, '_').slice(0, 150) || 'upload';
}
