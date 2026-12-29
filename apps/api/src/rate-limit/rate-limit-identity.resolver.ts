import { Injectable } from '@nestjs/common';
import {
  classifyLoginIdentifier,
  normalizeEmail,
  normalizeMobile,
  normalizeUsername,
  type RegisterRequest,
} from '@devlab/contracts';
import type { RateLimitConfig } from '../config/env';
import type { CurrentUser } from '../identity/identity.types';
import { normalizeClientIp } from './client-ip';
import { InjectRateLimitConfig } from './rate-limit.config';

@Injectable()
export class RateLimitIdentityResolver {
  private readonly ipv6PrefixLength: number;

  constructor(@InjectRateLimitConfig() config: RateLimitConfig) {
    this.ipv6PrefixLength = config.ipv6PrefixLength;
  }

  /** `ip` must be Fastify's resolved `request.ip`. */
  clientIp(request: { ip?: string }): string {
    return normalizeClientIp(request.ip, this.ipv6PrefixLength);
  }

  user(user: Pick<CurrentUser, 'id'>): string {
    return user.id;
  }

  loginIdentifier(identifier: string): string {
    const { kind, normalized } = classifyLoginIdentifier(identifier);
    return `${kind}:${normalized}`;
  }

  /** Unknown accounts get a stable synthetic identity so both paths behave alike. */
  loginAccount(userId: string | undefined, identifier: string): string {
    return userId ? `user:${userId}` : `unknown:${this.loginIdentifier(identifier)}`;
  }

  registerIdentifiers(input: Pick<RegisterRequest, 'email' | 'username' | 'mobile'>): string[] {
    return [
      `email:${normalizeEmail(input.email)}`,
      `username:${normalizeUsername(input.username)}`,
      `mobile:${normalizeMobile(input.mobile)}`,
    ];
  }

  session(sessionId: string): string {
    return sessionId;
  }
}
