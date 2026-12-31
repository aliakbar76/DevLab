import {
  PROFILE_IMAGE_MAX_BYTES,
  PROFILE_MESSAGES,
  PROFILE_MULTIPART_MAX_FIELDS,
  PROFILE_MULTIPART_MAX_FILES,
  PROFILE_MULTIPART_MAX_PARTS,
  PROFILE_RESUME_MAX_BYTES,
} from '@devlab/contracts';
import type { FastifyRequest } from 'fastify';
import { isTransportLimitError } from '../errors/domain-errors';
import {
  fieldValidationException,
  unsupportedProfileMediaTypeException,
  uploadTooLargeException,
  validationException,
} from './profile-errors';

export const PROFILE_TEXT_FIELDS = [
  'fullName',
  'mobile',
  'nationalId',
  'birthDate',
  'workExperience',
  'address',
  'website',
  'employmentType',
  'companyName',
  'skills',
  'biography',
  'termsAcceptance',
  'profileImageAction',
  'resumeAction',
] as const;

export const PROFILE_FILE_FIELDS = ['profileImage', 'resume'] as const;

export type ParsedProfileUpload = {
  fieldname: 'profileImage' | 'resume';
  filename: string;
  mimetype: string;
  bytes: Buffer;
};

export type ParsedProfileRequest = {
  payload: Record<string, unknown>;
  files: Partial<Record<'profileImage' | 'resume', ParsedProfileUpload>>;
};

const TEXT_FIELD_SET = new Set<string>(PROFILE_TEXT_FIELDS);
const FILE_FIELD_SET = new Set<string>(PROFILE_FILE_FIELDS);

function parseSkills(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value;
  }
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed) as unknown;
    } catch {
      throw fieldValidationException('skills', PROFILE_MESSAGES.skillsRequired, 'VALIDATION_ERROR');
    }
  }
  return [value];
}

function parseTerms(value: unknown): unknown {
  if (value === true || value === false) {
    return value;
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return value;
}

async function readLimited(stream: NodeJS.ReadableStream, maxBytes: number, path: string) {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > maxBytes) {
      throw uploadTooLargeException(
        path,
        path === 'resume' ? PROFILE_MESSAGES.resumeInvalid : PROFILE_MESSAGES.imageInvalid,
      );
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

export async function parseProfileHttpRequest(request: FastifyRequest): Promise<ParsedProfileRequest> {
  const contentType = String(request.headers['content-type'] ?? '');
  if (contentType.includes('multipart/form-data')) {
    return parseMultipart(request);
  }
  if (contentType.includes('application/json') || contentType.length === 0) {
    const body = request.body;
    if (body === undefined || body === null || typeof body !== 'object' || Array.isArray(body)) {
      throw validationException([{ path: '', code: 'VALIDATION_ERROR', message: 'Expected a JSON object' }]);
    }
    return { payload: { ...(body as Record<string, unknown>) }, files: {} };
  }
  throw unsupportedProfileMediaTypeException();
}

async function parseMultipart(request: FastifyRequest): Promise<ParsedProfileRequest> {
  const payload: Record<string, unknown> = {};
  const files: ParsedProfileRequest['files'] = {};
  const seen = new Set<string>();
  const skillValues: string[] = [];
  let fieldCount = 0;
  let fileCount = 0;
  let partCount = 0;

  try {
    for await (const part of request.parts({
      limits: {
        fields: PROFILE_MULTIPART_MAX_FIELDS,
        files: PROFILE_MULTIPART_MAX_FILES,
        parts: PROFILE_MULTIPART_MAX_PARTS,
        fileSize: PROFILE_RESUME_MAX_BYTES,
        fieldSize: 16_384,
      },
    })) {
      partCount += 1;
      if (partCount > PROFILE_MULTIPART_MAX_PARTS) {
        throw validationException([
          { path: '', code: 'VALIDATION_ERROR', message: 'Too many multipart parts' },
        ]);
      }

      if (part.type === 'file') {
        fileCount += 1;
        if (!FILE_FIELD_SET.has(part.fieldname)) {
          part.file.resume();
          throw validationException([
            {
              path: part.fieldname,
              code: 'VALIDATION_ERROR',
              message: PROFILE_MESSAGES.unknownField,
            },
          ]);
        }
        if (seen.has(part.fieldname) || files[part.fieldname as 'profileImage' | 'resume']) {
          part.file.resume();
          throw validationException([
            {
              path: part.fieldname,
              code: 'VALIDATION_ERROR',
              message: 'Duplicate upload field',
            },
          ]);
        }
        seen.add(part.fieldname);
        const maxBytes =
          part.fieldname === 'resume' ? PROFILE_RESUME_MAX_BYTES : PROFILE_IMAGE_MAX_BYTES;
        const bytes = await readLimited(part.file, maxBytes, part.fieldname);
        if (part.file.truncated) {
          throw uploadTooLargeException(
            part.fieldname,
            part.fieldname === 'resume' ? PROFILE_MESSAGES.resumeInvalid : PROFILE_MESSAGES.imageInvalid,
          );
        }
        files[part.fieldname as 'profileImage' | 'resume'] = {
          fieldname: part.fieldname as 'profileImage' | 'resume',
          filename: part.filename,
          mimetype: part.mimetype,
          bytes,
        };
        continue;
      }

      fieldCount += 1;
      if (part.fieldname === 'skills') {
        skillValues.push(String(part.value ?? ''));
        continue;
      }
      if (!TEXT_FIELD_SET.has(part.fieldname)) {
        throw validationException([
          {
            path: part.fieldname,
            code: 'VALIDATION_ERROR',
            message: PROFILE_MESSAGES.unknownField,
          },
        ]);
      }
      if (seen.has(part.fieldname)) {
        throw validationException([
          {
            path: part.fieldname,
            code: 'VALIDATION_ERROR',
            message: 'Duplicate field',
          },
        ]);
      }
      seen.add(part.fieldname);
      payload[part.fieldname] = part.value;
    }
  } catch (error) {
    if (error instanceof Error && 'getStatus' in error) {
      throw error;
    }
    if (isTransportLimitError(error)) {
      throw error;
    }
    throw validationException([
      { path: '', code: 'VALIDATION_ERROR', message: 'Malformed multipart request' },
    ]);
  }

  if (skillValues.length === 1) {
    payload.skills = parseSkills(skillValues[0]);
  } else if (skillValues.length > 1) {
    payload.skills = skillValues;
  }

  if (payload.termsAcceptance !== undefined) {
    payload.termsAcceptance = parseTerms(payload.termsAcceptance);
  }

  void fieldCount;
  void fileCount;
  return { payload, files };
}

export function coerceJsonPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const next = { ...payload };
  if (next.skills !== undefined) {
    next.skills = parseSkills(next.skills);
  }
  return next;
}
