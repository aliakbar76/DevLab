// Twin of apps/web/src/lib/status.ts. Admin uses label paths only.
import type { TaskStatus } from '@devlab/contracts';
import type { MessagePath } from '@devlab/i18n';

export const STATUS_LABEL_PATH = {
  TODO: 'status.TODO',
  IN_PROGRESS: 'status.IN_PROGRESS',
  DONE: 'status.DONE',
} as const satisfies Record<TaskStatus, MessagePath>;
