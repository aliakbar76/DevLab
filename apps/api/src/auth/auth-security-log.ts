import { Logger } from '@nestjs/common';

const logger = new Logger('AuthSecurity');

type SecurityEvent =
  | 'auth.login.succeeded'
  | 'auth.refresh.rotated'
  | 'auth.refresh.reuse_detected'
  | 'auth.session.revoked'
  | 'auth.csrf.rejected'
  | 'auth.refresh.conflict';

export function logAuthSecurityEvent(
  event: SecurityEvent,
  details: Record<string, string | number | boolean | null | undefined>,
): void {
  logger.log({
    event,
    ...sanitize(details),
  });
}

function sanitize(
  details: Record<string, string | number | boolean | null | undefined>,
): Record<string, string | number | boolean | null> {
  const safe: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(details)) {
    if (value === undefined) {
      continue;
    }
    const lowered = key.toLowerCase();
    if (
      lowered.includes('token') ||
      lowered.includes('cookie') ||
      lowered.includes('password') ||
      lowered.includes('authorization') ||
      lowered.includes('csrf') ||
      lowered.includes('secret')
    ) {
      continue;
    }
    safe[key] = value;
  }
  return safe;
}
