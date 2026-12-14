import { createHash } from 'node:crypto';

export type NamespaceParts = {
  runId: string;
  projectName: string;
  workerIndex: number;
  testId: string;
  retryIndex: number;
  repeatIndex: number;
};

/**
 * Compact, unique, reproducible namespace for owned test data.
 * Keeps identifiers short enough for emails/names while encoding isolation keys.
 */
export function buildTestNamespace(parts: NamespaceParts): string {
  const testHash = createHash('sha1')
    .update(parts.testId)
    .digest('hex')
    .slice(0, 8);

  const projectHash = createHash('sha1')
    .update(parts.projectName)
    .digest('hex')
    .slice(0, 4);

  // Example: rabc123_w0_p1a2_t9f3e2c1_r0_x1
  return [
    parts.runId.slice(0, 10),
    `w${parts.workerIndex}`,
    `p${projectHash}`,
    `t${testHash}`,
    `r${parts.retryIndex}`,
    `x${parts.repeatIndex}`,
  ].join('_');
}

export function namespacedEmail(namespace: string, label: string): string {
  return `${label}.${namespace}@e2e.devlab.local`.toLowerCase();
}

export function namespacedLabel(namespace: string, label: string): string {
  // Keep human-readable prefix for UI assertions.
  return `${label} [${namespace}]`;
}
