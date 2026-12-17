import type { MessagePath } from '@devlab/i18n';

type Translator = (path: MessagePath) => string;
type FieldName = 'name' | 'title' | 'description';

export function validationMessage(
  error: { type?: string; message?: string } | undefined,
  t: Translator,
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

  return raw || t('validation.required');
}

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.length > 0 ? error.message : fallback;
}
