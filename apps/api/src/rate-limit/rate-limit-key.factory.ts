import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { RateLimitConfig } from '../config/env';
import type { RateLimitPolicyId } from '../config/rate-limit-policies';
import { InjectRateLimitConfig } from './rate-limit.config';

const KEY_VERSION = 'v1';
export const MAX_IDENTITY_LENGTH = 512;

@Injectable()
export class RateLimitKeyFactory {
  readonly namespace: string;
  private readonly secret: string;

  constructor(@InjectRateLimitConfig() config: RateLimitConfig) {
    this.namespace = `${config.keyPrefix}:${config.environment}:rl:${KEY_VERSION}`;
    this.secret = config.hmacSecret;
  }

  create(policyId: RateLimitPolicyId, identity: string): string {
    if (identity.length === 0 || identity.length > MAX_IDENTITY_LENGTH) {
      throw new Error('Rate limit identity length is out of bounds');
    }
    const digest = createHmac('sha256', this.secret)
      .update(`${policyId}\0${identity}`)
      .digest('base64url');
    return `${this.namespace}:${policyId}:${digest}`;
  }
}
