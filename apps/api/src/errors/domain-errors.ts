import {
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { API_ERROR_CODES, PROFILE_ERROR_CODES, type ApiFieldError } from '@devlab/contracts';

export function projectNotFoundException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.PROJECT_NOT_FOUND,
    message: 'Project not found',
  });
}

export function taskNotFoundException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.TASK_NOT_FOUND,
    message: 'Task not found',
  });
}

export function userNotFoundException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.USER_NOT_FOUND,
    message: 'User not found',
  });
}

export function assigneeNotMemberException() {
  return new NotFoundException({
    statusCode: 404,
    code: API_ERROR_CODES.ASSIGNEE_NOT_MEMBER,
    message: 'Assignee is not a member of this project',
  });
}

export function payloadTooLargeException(options?: {
  path?: string;
  fieldMessage?: string;
}): PayloadTooLargeException {
  const fieldErrors: ApiFieldError[] | undefined = options?.path
    ? [
        {
          path: options.path,
          code: PROFILE_ERROR_CODES.UPLOAD_REJECTED,
          message: options.fieldMessage ?? 'Request payload is too large',
        },
      ]
    : undefined;
  return new PayloadTooLargeException({
    statusCode: 413,
    code: API_ERROR_CODES.PAYLOAD_TOO_LARGE,
    message: 'Request payload is too large',
    ...(fieldErrors ? { fieldErrors } : {}),
  });
}

export function unsupportedMediaTypeException(): UnsupportedMediaTypeException {
  return new UnsupportedMediaTypeException({
    statusCode: 415,
    code: API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE,
    message: 'Unsupported media type',
  });
}

export function isTransportLimitError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; statusCode?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code : '';
  return code.startsWith('FST_') || candidate.statusCode === 413 || candidate.statusCode === 415;
}
