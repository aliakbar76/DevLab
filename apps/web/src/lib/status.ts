// Twin of apps/admin/src/lib/status.ts. Web also exports STATUS_OPTION_PATH for task forms.
import type { TaskStatus } from '@devlab/contracts';
import type { MessagePath } from '@devlab/i18n';

export const STATUS_LABEL_PATH = {
  TODO: 'status.TODO',
  IN_PROGRESS: 'status.IN_PROGRESS',
  DONE: 'status.DONE',
} as const satisfies Record<TaskStatus, MessagePath>;

export const STATUS_OPTION_PATH = {
  TODO: 'status.options.TODO',
  IN_PROGRESS: 'status.options.IN_PROGRESS',
  DONE: 'status.options.DONE',
} as const satisfies Record<TaskStatus, MessagePath>;
