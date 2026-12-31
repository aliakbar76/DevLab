/** Focus the first control marked invalid inside `root` (or the document). */
export function focusFirstInvalidField(root?: ParentNode | null): boolean {
  const scope = root ?? (typeof document === 'undefined' ? null : document);
  if (!scope) return false;
  const field = scope.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!field) return false;
  field.focus();
  return true;
}
