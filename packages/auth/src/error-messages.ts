import {
  API_ERROR_CODES,
  AUTH_ERROR_CODES,
  PROFILE_ERROR_CODES,
  PROFILE_MESSAGES,
  type ApiFieldError,
} from '@devlab/contracts';
import type { MessagePath } from '@devlab/i18n';
import {
  ApiError,
  UnexpectedResponseError,
  isAbortError,
  isNetworkError,
  isRateLimitError,
  isTimeoutError,
  isTransientApiError,
} from './api-error';

export type ErrorTranslator = (
  path: MessagePath,
  vars?: Record<string, string | number>,
) => string;

const CODE_MESSAGES: Record<string, MessagePath> = {
  [AUTH_ERROR_CODES.INVALID_CREDENTIALS]: 'auth.invalidCredentials',
  [AUTH_ERROR_CODES.UNAUTHORIZED]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.FORBIDDEN]: 'errors.forbidden',
  [AUTH_ERROR_CODES.CONFLICT]: 'auth.conflict',
  [AUTH_ERROR_CODES.RATE_LIMIT_EXCEEDED]: 'rateLimit.limited',
  [AUTH_ERROR_CODES.RATE_LIMIT_UNAVAILABLE]: 'rateLimit.unavailable',
  [AUTH_ERROR_CODES.VALIDATION_ERROR]: 'errors.validation',
  [AUTH_ERROR_CODES.ACCESS_TOKEN_MISSING]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.ACCESS_TOKEN_EXPIRED]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.ACCESS_TOKEN_INVALID]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.REFRESH_TOKEN_MISSING]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.REFRESH_TOKEN_INVALID]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.REFRESH_TOKEN_EXPIRED]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.REFRESH_TOKEN_REUSE_DETECTED]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.SESSION_EXPIRED]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.SESSION_REVOKED]: 'errors.unauthorized',
  [AUTH_ERROR_CODES.CSRF_VALIDATION_FAILED]: 'errors.unauthorized',
  [PROFILE_ERROR_CODES.PROFILE_NOT_FOUND]: 'profile.loadError',
  [PROFILE_ERROR_CODES.PROFILE_ALREADY_EXISTS]: 'errors.conflict',
  [PROFILE_ERROR_CODES.NATIONAL_ID_TAKEN]: 'fieldErrors.NATIONAL_ID_TAKEN',
  [PROFILE_ERROR_CODES.PROFILE_MOBILE_TAKEN]: 'fieldErrors.PROFILE_MOBILE_TAKEN',
  [PROFILE_ERROR_CODES.UPLOAD_REJECTED]: 'fieldErrors.UPLOAD_REJECTED',
  [API_ERROR_CODES.PROJECT_NOT_FOUND]: 'errors.projectNotFound',
  [API_ERROR_CODES.TASK_NOT_FOUND]: 'errors.taskNotFound',
  [API_ERROR_CODES.USER_NOT_FOUND]: 'errors.userNotFound',
  [API_ERROR_CODES.ASSIGNEE_NOT_MEMBER]: 'errors.assigneeNotMember',
  [API_ERROR_CODES.NOT_FOUND]: 'errors.notFound',
  [API_ERROR_CODES.PAYLOAD_TOO_LARGE]: 'errors.payloadTooLarge',
  [API_ERROR_CODES.MALFORMED_REQUEST]: 'errors.malformed',
  [API_ERROR_CODES.UNSUPPORTED_MEDIA_TYPE]: 'errors.malformed',
  [API_ERROR_CODES.INTERNAL_ERROR]: 'errors.generic',
  [API_ERROR_CODES.SERVICE_UNAVAILABLE]: 'errors.unavailable',
  [API_ERROR_CODES.BAD_REQUEST]: 'errors.validation',
};

const FIELD_MESSAGES: Record<string, MessagePath> = {
  REQUIRED: 'fieldErrors.REQUIRED',
  TOO_SHORT: 'fieldErrors.TOO_SHORT',
  TOO_LONG: 'fieldErrors.TOO_LONG',
  INVALID: 'fieldErrors.INVALID',
  INVALID_TYPE: 'fieldErrors.INVALID_TYPE',
  UNKNOWN_FIELD: 'fieldErrors.UNKNOWN_FIELD',
  VALIDATION_ERROR: 'fieldErrors.VALIDATION_ERROR',
  NATIONAL_ID_TAKEN: 'fieldErrors.NATIONAL_ID_TAKEN',
  PROFILE_MOBILE_TAKEN: 'fieldErrors.PROFILE_MOBILE_TAKEN',
  UPLOAD_REJECTED: 'fieldErrors.UPLOAD_REJECTED',
  TERMS_ACCEPTANCE_REQUIRED: 'fieldErrors.TERMS_ACCEPTANCE_REQUIRED',
  PROTECTED_FIELD: 'fieldErrors.PROTECTED_FIELD',
  PASSWORD_MISMATCH: 'fieldErrors.PASSWORD_MISMATCH',
  INVALID_USERNAME: 'fieldErrors.INVALID_USERNAME',
  INVALID_MOBILE: 'fieldErrors.INVALID_MOBILE',
};

const CLIENT_MESSAGE_PATHS: Record<string, MessagePath> = {
  'Passwords do not match': 'fieldErrors.PASSWORD_MISMATCH',
  'Invalid email': 'validation.invalidEmail',
  'Enter a valid international mobile number': 'fieldErrors.INVALID_MOBILE',
  'Username must not contain @': 'fieldErrors.INVALID_USERNAME',
  'Username may only contain lowercase letters, numbers, dots, underscores, and hyphens':
    'fieldErrors.INVALID_USERNAME',
  [PROFILE_MESSAGES.fullNameRequired]: 'profile.validation.fullNameRequired',
  [PROFILE_MESSAGES.fullNameLength]: 'profile.validation.fullNameLength',
  [PROFILE_MESSAGES.fullNameCharset]: 'profile.validation.fullNameCharset',
  [PROFILE_MESSAGES.mobileRequired]: 'profile.validation.mobileRequired',
  [PROFILE_MESSAGES.mobileInvalid]: 'profile.validation.mobileInvalid',
  [PROFILE_MESSAGES.nationalIdRequired]: 'profile.validation.nationalIdRequired',
  [PROFILE_MESSAGES.nationalIdInvalid]: 'profile.validation.nationalIdInvalid',
  [PROFILE_MESSAGES.birthDateRequired]: 'profile.validation.birthDateRequired',
  [PROFILE_MESSAGES.birthDateInvalid]: 'profile.validation.birthDateInvalid',
  [PROFILE_MESSAGES.birthDateFuture]: 'profile.validation.birthDateFuture',
  [PROFILE_MESSAGES.birthDateAge]: 'profile.validation.birthDateAge',
  [PROFILE_MESSAGES.workExperienceRequired]: 'profile.validation.workExperienceRequired',
  [PROFILE_MESSAGES.workExperienceInvalid]: 'profile.validation.workExperienceInvalid',
  [PROFILE_MESSAGES.workExperienceAge]: 'profile.validation.workExperienceAge',
  [PROFILE_MESSAGES.addressLength]: 'profile.validation.addressLength',
  [PROFILE_MESSAGES.websiteInvalid]: 'profile.validation.websiteInvalid',
  [PROFILE_MESSAGES.employmentTypeRequired]: 'profile.validation.employmentTypeRequired',
  [PROFILE_MESSAGES.companyNameRequired]: 'profile.validation.companyNameRequired',
  [PROFILE_MESSAGES.companyNameLength]: 'profile.validation.companyNameLength',
  [PROFILE_MESSAGES.companyNameForbidden]: 'profile.validation.companyNameForbidden',
  [PROFILE_MESSAGES.skillsRequired]: 'profile.validation.skillsRequired',
  [PROFILE_MESSAGES.skillLength]: 'profile.validation.skillLength',
  [PROFILE_MESSAGES.skillCharset]: 'profile.validation.skillCharset',
  [PROFILE_MESSAGES.biographyLength]: 'profile.validation.biographyLength',
  [PROFILE_MESSAGES.termsRequired]: 'profile.validation.termsRequired',
  [PROFILE_MESSAGES.unknownField]: 'profile.validation.unknownField',
  [PROFILE_MESSAGES.imageInvalid]: 'profile.validation.imageInvalid',
  [PROFILE_MESSAGES.resumeInvalid]: 'profile.validation.resumeInvalid',
};

export function translateFormFieldError(
  error: { type?: string; message?: string } | undefined,
  t: ErrorTranslator,
): string | null {
  if (!error) return null;
  if (error.type && FIELD_MESSAGES[error.type]) {
    return t(FIELD_MESSAGES[error.type]!);
  }
  const raw = error.message?.trim() ?? '';
  if (raw && FIELD_MESSAGES[raw]) {
    return t(FIELD_MESSAGES[raw]!);
  }
  return resolveClientFieldError(error, t);
}

export function resolveErrorMessage(
  error: unknown,
  t: ErrorTranslator,
  fallback: MessagePath = 'errors.generic',
): string {
  if (isAbortError(error)) return t(fallback);
  if (isTimeoutError(error)) return t('errors.timeout');
  if (isNetworkError(error)) return t('errors.network');
  if (error instanceof ApiError) {
    if (error.status === 403) return t('errors.forbidden');
    if (error.code && CODE_MESSAGES[error.code]) {
      return t(CODE_MESSAGES[error.code]!);
    }
    if (error.status === 404) return t('errors.notFound');
    if (error.status === 409) return t('errors.conflict');
    if (error.status === 401) return t('errors.unauthorized');
    if (error.status >= 500) return t('errors.generic');
  }
  return t(fallback);
}

export function resolveFieldErrorMessage(field: ApiFieldError, t: ErrorTranslator): string {
  const path = FIELD_MESSAGES[field.code];
  if (path) return t(path);
  return t('fieldErrors.VALIDATION_ERROR');
}

export function resolveClientFieldError(
  error: { type?: string; message?: string } | undefined,
  t: ErrorTranslator,
): string | null {
  if (!error) return null;

  const raw = error.message?.trim() ?? '';
  if (raw && CLIENT_MESSAGE_PATHS[raw]) {
    return t(CLIENT_MESSAGE_PATHS[raw]!);
  }

  const type = error.type ?? '';
  if (type === 'too_big' || /at most \d+/i.test(raw) || /too long/i.test(raw)) {
    return t('fieldErrors.TOO_LONG');
  }
  if (type === 'too_small' || /at least \d+/i.test(raw) || /string must contain/i.test(raw) || /required/i.test(raw)) {
    const minMatch = raw.match(/at least (\d+)/i);
    if (!minMatch || Number(minMatch[1]) <= 1) {
      return t('fieldErrors.REQUIRED');
    }
    return t('fieldErrors.TOO_SHORT');
  }
  if (type === 'invalid_type' || type === 'invalid_string' || /invalid/i.test(raw)) {
    return t('fieldErrors.INVALID');
  }

  return t('fieldErrors.VALIDATION_ERROR');
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

export function isForbiddenError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

export function loadErrorTitle(
  error: unknown,
  t: ErrorTranslator,
  notFound: MessagePath = 'errors.notFound',
): string {
  if (isForbiddenError(error)) return t('errors.forbidden');
  if (isNotFoundError(error)) return t(notFound);
  return t('errors.loadFailed');
}

export function requestIdOf(error: unknown): string | undefined {
  if (error instanceof ApiError || error instanceof UnexpectedResponseError) {
    return error.requestId;
  }
  return undefined;
}

export type ModalErrorKind = 'network' | 'server' | 'timeout' | 'generic' | 'unavailable' | 'limited';

export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function classifyModalError(error: unknown): ModalErrorKind {
  if (isTimeoutError(error)) return 'timeout';
  if (isNetworkError(error)) return 'network';
  if (isRateLimitError(error)) return 'limited';
  if (isTransientApiError(error)) return 'unavailable';
  if (error instanceof ApiError && error.status >= 500 && !isTransientApiError(error)) {
    return 'server';
  }
  if (
    error instanceof UnexpectedResponseError &&
    (error.status === undefined || error.status >= 500)
  ) {
    return 'server';
  }
  return 'generic';
}

export function isDecisionNeededFailure(error: unknown): boolean {
  const kind = classifyModalError(error);
  return kind === 'network' || kind === 'timeout' || kind === 'server' || kind === 'unavailable';
}

export function errorCodeOf(error: unknown): string | undefined {
  if (error instanceof ApiError) return error.code ?? String(error.status);
  if (isTimeoutError(error)) return 'TIMEOUT';
  if (isNetworkError(error)) return 'NETWORK_ERROR';
  if (error instanceof UnexpectedResponseError) return 'UNEXPECTED_RESPONSE';
  return undefined;
}

export function resolveModalCopy(
  error: unknown,
  t: ErrorTranslator,
  offline = isBrowserOffline(),
): { kind: ModalErrorKind; title: string; description: string } {
  const kind = classifyModalError(error);
  if (kind === 'timeout') {
    return {
      kind,
      title: t('errors.modalTimeoutTitle'),
      description: t('errors.modalTimeoutDescription'),
    };
  }
  if (kind === 'network') {
    if (offline) {
      return {
        kind,
        title: t('errors.modalOfflineTitle'),
        description: t('errors.modalOfflineDescription'),
      };
    }
    return {
      kind,
      title: t('errors.modalNetworkTitle'),
      description: t('errors.modalNetworkDescription'),
    };
  }
  if (kind === 'server') {
    return {
      kind,
      title: t('errors.modalServerTitle'),
      description: t('errors.modalServerDescription'),
    };
  }
  if (kind === 'unavailable') {
    return {
      kind,
      title: t('rateLimit.unavailable'),
      description: t('rateLimit.ready'),
    };
  }
  if (kind === 'limited') {
    return {
      kind,
      title: t('rateLimit.limited'),
      description: t('rateLimit.ready'),
    };
  }
  return {
    kind,
    title: t('errors.modalTitle'),
    description: resolveErrorMessage(error, t),
  };
}

export function resolveBootstrapModalCopy(
  error: unknown,
  fallbackKind: 'limited' | 'unavailable',
  t: ErrorTranslator,
  offline = isBrowserOffline(),
): { kind: ModalErrorKind; title: string; description: string } {
  if (error !== undefined && error !== null) {
    const classified = classifyModalError(error);
    if (classified !== 'generic') {
      return resolveModalCopy(error, t, offline);
    }
  }
  return resolveModalCopy(
    fallbackKind === 'limited'
      ? new ApiError(t('rateLimit.limited'), 429, { code: 'RATE_LIMIT_EXCEEDED' })
      : new ApiError(t('rateLimit.unavailable'), 503, { code: 'RATE_LIMIT_UNAVAILABLE' }),
    t,
    offline,
  );
}

export function isDevelopmentErrorDetail(): boolean {
  return process.env.NODE_ENV !== 'production';
}
