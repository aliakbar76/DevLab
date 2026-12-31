import { resolveErrorMessage, type ErrorTranslator } from '@devlab/auth';
import type { MessagePath } from '@devlab/i18n';

type FieldName = 'name' | 'title' | 'description';

export function validationMessage(
  error: { type?: string; message?: string } | undefined,
  t: ErrorTranslator,
  field: FieldName,
): string | null {
  if (!error) return null;

  const type = error.type ?? '';
  const raw = error.message ?? '';
  const tooBig = type === 'too_big' || /at most/i.test(raw);
  const tooSmall = type === 'too_small' || /at least|required|string must contain/i.test(raw);

  if (tooBig) {
    if (field === 'name') return t('validation.nameTooLong');
    if (field === 'title') return t('validation.titleTooLong');
    return t('validation.descriptionTooLong');
  }

  if (tooSmall) {
    if (field === 'title') return t('validation.titleRequired');
    if (field === 'name') return t('validation.tooShort');
    return t('validation.required');
  }

  return t('validation.required');
}

export function errorMessage(error: unknown, fallback: string, t?: ErrorTranslator): string {
  if (t) return resolveErrorMessage(error, t);
  return fallback;
}

export function loadErrorTitle(isNotFound: boolean, t: (path: MessagePath) => string): string {
  return isNotFound ? t('errors.projectNotFound') : t('errors.loadFailed');
}
