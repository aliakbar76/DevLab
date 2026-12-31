import { randomUUID } from 'node:crypto';
import { REQUEST_ID_HEADER, isSafeRequestId } from '@devlab/contracts';
import type { IncomingMessage } from 'node:http';

export function resolveRequestId(request: IncomingMessage): string {
  const header = request.headers[REQUEST_ID_HEADER.toLowerCase()];
  const candidate = Array.isArray(header) ? header[0] : header;
  if (isSafeRequestId(candidate)) {
    return candidate;
  }
  return randomUUID();
}

export { REQUEST_ID_HEADER };
