import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { getEnvConfig } from '../config/env';

@Injectable()
export class PasswordHashService {
  /** Precomputed dummy hash for constant-time unknown-user paths. */
  private dummyHashPromise: Promise<string> | null = null;

  private get options() {
    const config = getEnvConfig();
    return {
      memoryCost: config.ARGON2_MEMORY_KIB,
      timeCost: config.ARGON2_TIME_COST,
      parallelism: config.ARGON2_PARALLELISM,
      outputLen: 32,
    } as const;
  }

  hash(password: string): Promise<string> {
    return hash(password, this.options);
  }

  verify(passwordHash: string, password: string): Promise<boolean> {
    return verify(passwordHash, password, this.options);
  }

  async verifyOrDummy(passwordHash: string | null | undefined, password: string): Promise<boolean> {
    if (passwordHash) {
      return this.verify(passwordHash, password);
    }
    const dummy = await this.getDummyHash();
    await this.verify(dummy, password);
    return false;
  }

  private getDummyHash(): Promise<string> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.hash('devlab-dummy-password-not-a-secret');
    }
    return this.dummyHashPromise;
  }
}
