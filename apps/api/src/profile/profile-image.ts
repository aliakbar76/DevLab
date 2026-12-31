import {
  PROFILE_IMAGE_MAX_BYTES,
  PROFILE_IMAGE_MAX_DIMENSION,
  PROFILE_IMAGE_MAX_PIXELS,
  PROFILE_MESSAGES,
} from '@devlab/contracts';
import sharp from 'sharp';
import { uploadRejectedException, uploadTooLargeException } from './profile-errors';

export type InspectedProfileImage = {
  bytes: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  extension: '.jpg' | '.png' | '.webp';
  width: number;
  height: number;
};

const FORMAT_META = {
  jpeg: { mimeType: 'image/jpeg', extension: '.jpg' },
  png: { mimeType: 'image/png', extension: '.png' },
  webp: { mimeType: 'image/webp', extension: '.webp' },
} as const;

export async function inspectAndReencodeProfileImage(
  bytes: Buffer,
  declaredMime: string,
  filename: string,
): Promise<InspectedProfileImage> {
  if (bytes.length === 0) {
    throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
  }
  if (bytes.length > PROFILE_IMAGE_MAX_BYTES) {
    throw uploadTooLargeException('profileImage', PROFILE_MESSAGES.imageInvalid);
  }

  const lowerName = filename.toLowerCase();
  const extensionOk = ['.jpg', '.jpeg', '.png', '.webp'].some((ext) => lowerName.endsWith(ext));
  if (!extensionOk) {
    throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(declaredMime)) {
    throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
  }

  try {
    const pipeline = sharp(bytes, {
      failOn: 'error',
      limitInputPixels: PROFILE_IMAGE_MAX_PIXELS,
      sequentialRead: true,
    }).rotate();
    const metadata = await pipeline.metadata();
    const format = metadata.format;
    if (format !== 'jpeg' && format !== 'png' && format !== 'webp') {
      throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
    }
    if (declaredMime !== FORMAT_META[format].mimeType) {
      throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
    }
    const extensionMatches =
      (format === 'jpeg' && (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg'))) ||
      (format === 'png' && lowerName.endsWith('.png')) ||
      (format === 'webp' && lowerName.endsWith('.webp'));
    if (!extensionMatches) {
      throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
    }
    const width = metadata.width ?? 0;
    const height = metadata.height ?? 0;
    if (
      width < 1 ||
      height < 1 ||
      width > PROFILE_IMAGE_MAX_DIMENSION ||
      height > PROFILE_IMAGE_MAX_DIMENSION
    ) {
      throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
    }

    const encoded =
      format === 'jpeg'
        ? await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer()
        : format === 'png'
          ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
          : await pipeline.webp({ quality: 90 }).toBuffer();

    const verified = await sharp(encoded).metadata();
    return {
      bytes: encoded,
      mimeType: FORMAT_META[format].mimeType,
      extension: FORMAT_META[format].extension,
      width: verified.width ?? width,
      height: verified.height ?? height,
    };
  } catch (error) {
    if (error instanceof Error && 'getStatus' in error) {
      throw error;
    }
    throw uploadRejectedException('profileImage', PROFILE_MESSAGES.imageInvalid);
  }
}
