import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, resolve, sep } from 'node:path';
import { Injectable } from '@nestjs/common';
import { getEnvConfig } from '../config/env';

export type StoredProfileAsset = {
  storageKey: string;
  absolutePath: string;
};

@Injectable()
export class ProfileStorageService {
  rootDir(): string {
    const configured = getEnvConfig().PROFILE_STORAGE_DIR;
    return isAbsolute(configured) ? configured : resolve(process.cwd(), configured);
  }

  createStorageKey(userId: string, kind: 'image' | 'resume', extension: string): string {
    return `${userId}/${kind}-${randomUUID()}${extension}`;
  }

  resolveKey(storageKey: string): string {
    if (
      storageKey.includes('..') ||
      storageKey.includes('\\') ||
      storageKey.startsWith('/') ||
      storageKey.includes('\0')
    ) {
      throw new Error('Invalid storage key');
    }
    const absolute = resolve(this.rootDir(), storageKey);
    const root = this.rootDir();
    if (absolute !== root && !absolute.startsWith(root + sep)) {
      throw new Error('Invalid storage key');
    }
    return absolute;
  }

  async write(storageKey: string, bytes: Buffer): Promise<StoredProfileAsset> {
    const absolutePath = this.resolveKey(storageKey);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, bytes);
    return { storageKey, absolutePath };
  }

  async read(storageKey: string): Promise<Buffer> {
    return readFile(this.resolveKey(storageKey));
  }

  async delete(storageKey: string | null | undefined): Promise<void> {
    if (!storageKey) {
      return;
    }
    try {
      await unlink(this.resolveKey(storageKey));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'ENOENT') {
        throw error;
      }
    }
  }

  checksum(bytes: Buffer): string {
    return createHash('sha256').update(bytes).digest('hex');
  }
}
