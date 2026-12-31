import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { payloadTooLargeException, unsupportedMediaTypeException } from '../errors/domain-errors';
import {
  PROFILE_ERROR_CODES,
  PROFILE_MESSAGES,
  type ProfileFieldError,
} from '@devlab/contracts';
import type { ZodError } from 'zod';

export function fieldPath(path: (string | number)[]): string {
  return path.map(String).join('.');
}

export function zodFieldErrors(error: ZodError): ProfileFieldError[] {
  return error.issues.map((issue) => ({
    path: fieldPath(issue.path),
    code: PROFILE_ERROR_CODES.VALIDATION_ERROR,
    message: issue.message,
  }));
}

export function validationException(fieldErrors: ProfileFieldError[], message = 'Validation failed') {
  return new BadRequestException({
    statusCode: 400,
    code: PROFILE_ERROR_CODES.VALIDATION_ERROR,
    message,
    fieldErrors,
  });
}

export function fieldValidationException(path: string, message: string, code: string) {
  return validationException([{ path, code, message }]);
}

export function profileMissingException() {
  return new NotFoundException({
    statusCode: 404,
    code: PROFILE_ERROR_CODES.PROFILE_NOT_FOUND,
    message: PROFILE_MESSAGES.profileMissing,
  });
}

export function profileExistsException() {
  return new ConflictException({
    statusCode: 409,
    code: PROFILE_ERROR_CODES.PROFILE_ALREADY_EXISTS,
    message: PROFILE_MESSAGES.profileExists,
  });
}

export function uniquenessException(path: 'nationalId' | 'mobile') {
  const code =
    path === 'nationalId'
      ? PROFILE_ERROR_CODES.NATIONAL_ID_TAKEN
      : PROFILE_ERROR_CODES.PROFILE_MOBILE_TAKEN;
  const message =
    path === 'nationalId' ? PROFILE_MESSAGES.nationalIdTaken : PROFILE_MESSAGES.mobileTaken;
  return new ConflictException({
    statusCode: 409,
    code,
    message,
    fieldErrors: [{ path, code, message }],
  });
}

export function uploadRejectedException(path: string, message: string) {
  return new BadRequestException({
    statusCode: 400,
    code: PROFILE_ERROR_CODES.UPLOAD_REJECTED,
    message,
    fieldErrors: [{ path, code: PROFILE_ERROR_CODES.UPLOAD_REJECTED, message }],
  });
}

export function uploadTooLargeException(path: string, message: string) {
  return payloadTooLargeException({ path, fieldMessage: message });
}

export function unsupportedProfileMediaTypeException() {
  return unsupportedMediaTypeException();
}
