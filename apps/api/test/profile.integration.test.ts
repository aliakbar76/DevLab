import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@devlab/database';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import sharp from 'sharp';
import { createAuthTestApp } from '../src/auth/create-test-app';
import { PasswordHashService } from '../src/auth/password-hash.service';
import { applyAuthTestEnv, TEST_ORIGIN } from '../src/auth/test-env';
import { ProfileClock } from '../src/profile/profile-clock';

const PASSWORD = 'ProfileTestPass1!';
const USER_A = 'clprofuser000000000000001';
const USER_B = 'clprofuser000000000000002';
const NATIONAL_A = '0013542419';
const NATIONAL_B = '0499370899';

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    fullName: 'Profile User',
    mobile: '09121111111',
    nationalId: NATIONAL_A,
    birthDate: '1990-01-15',
    workExperience: 0,
    employmentType: 'employed',
    companyName: 'DevLab',
    skills: ['TypeScript', 'Node.js'],
    termsAcceptance: true,
    ...overrides,
  };
}

async function login(app: NestFastifyApplication, identifier: string) {
  const response = await app.inject({
    method: 'POST',
    url: '/auth/login',
    headers: { origin: TEST_ORIGIN, 'content-type': 'application/json' },
    payload: { identifier, password: PASSWORD },
  });
  expect(response.statusCode).toBe(200);
  return { authorization: `Bearer ${response.json().accessToken}` };
}

function multipartBody(
  fields: Record<string, string>,
  files: Array<{ field: string; filename: string; mime: string; bytes: Buffer }> = [],
) {
  const boundary = '----devlabprofile';
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }
  for (const file of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.mime}\r\n\r\n`,
      ),
    );
    chunks.push(file.bytes);
    chunks.push(Buffer.from('\r\n'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

describe('Profile API', () => {
  let app: NestFastifyApplication;
  let prisma: PrismaClient;
  let authA: Record<string, string>;
  let authB: Record<string, string>;

  beforeAll(async () => {
    const { config: loadDotenv } = await import('dotenv');
    const { resolve } = await import('node:path');
    loadDotenv({ path: resolve(process.cwd(), '../../.env') });
    loadDotenv({ path: resolve(process.cwd(), '.env') });
    applyAuthTestEnv({ API_PORT: '4020' });

    prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
    await prisma.$connect();
    await prisma.userProfile.deleteMany();
    await prisma.user.deleteMany({ where: { id: { in: [USER_A, USER_B] } } });

    app = await createAuthTestApp();
    const passwords = app.get(PasswordHashService);
    const passwordHash = await passwords.hash(PASSWORD);
    await prisma.user.createMany({
      data: [
        {
          id: USER_A,
          name: 'User A',
          username: 'profile.a',
          usernameNormalized: 'profile.a',
          email: 'profile.a@devlab.local',
          emailNormalized: 'profile.a@devlab.local',
          mobile: '+447911188001',
          mobileNormalized: '+447911188001',
          passwordHash,
        },
        {
          id: USER_B,
          name: 'User B',
          username: 'profile.b',
          usernameNormalized: 'profile.b',
          email: 'profile.b@devlab.local',
          emailNormalized: 'profile.b@devlab.local',
          mobile: '+447911188002',
          mobileNormalized: '+447911188002',
          passwordHash,
        },
      ],
    });
    authA = await login(app, 'profile.a');
    authB = await login(app, 'profile.b');
  });

  beforeEach(async () => {
    await prisma.userProfile.deleteMany({ where: { userId: { in: [USER_A, USER_B] } } });
  });

  afterAll(async () => {
    await prisma.userProfile.deleteMany({ where: { userId: { in: [USER_A, USER_B] } } });
    await prisma.user.deleteMany({ where: { id: { in: [USER_A, USER_B] } } });
    await app?.close();
    await prisma?.$disconnect();
  });

  it('requires authentication and returns an empty profile for the current user', async () => {
    const anonymous = await app.inject({ method: 'GET', url: '/profile' });
    expect(anonymous.statusCode).toBe(401);

    const current = await app.inject({ method: 'GET', url: '/profile', headers: authA });
    expect(current.statusCode).toBe(200);
    expect(current.json().profile).toBeNull();
    expect(current.json().account.email).toBe('profile.a@devlab.local');
    expect(current.json().account.accountMobile).toBe('+447911188001');
  });

  it('persists a valid profile, sets server terms metadata, and reloads', async () => {
    const clock = app.get(ProfileClock);
    const before = clock.now().getTime();
    const created = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload({ termsAcceptedAt: '2000-01-01T00:00:00.000Z', termsVersion: 'client' }),
    });
    expect(created.statusCode).toBe(400);

    const saved = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload(),
    });
    expect(saved.statusCode).toBe(201);
    const body = saved.json();
    expect(body.profile.mobile).toBe('+989121111111');
    expect(body.profile.workExperience).toBe(0);
    expect(body.profile.termsVersion).toBe('2026-01');
    expect(new Date(body.profile.termsAcceptedAt).getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(body.account.accountMobile).toBe('+447911188001');

    const reloaded = await app.inject({ method: 'GET', url: '/profile', headers: authA });
    expect(reloaded.json().profile.nationalId).toBe(NATIONAL_A);
    expect(reloaded.json().profile.birthDate).toBe('1990-01-15');
    const user = await prisma.user.findUnique({ where: { id: USER_A } });
    expect(user?.name).toBe('Profile User');
    expect(user?.mobile).toBe('+447911188001');
  });

  it('rejects invalid, unknown, and protected fields even when the client skips the UI', async () => {
    const invalid = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload({ workExperience: '', termsAcceptance: 'false' }),
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().fieldErrors.length).toBeGreaterThan(0);

    const unknown = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload({ userId: USER_B, email: 'other@devlab.local' }),
    });
    expect(unknown.statusCode).toBe(400);
  });

  it('prevents partial updates from bypassing employment and company rules', async () => {
    await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload(),
    });
    const bypass = await app.inject({
      method: 'PATCH',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: { employmentType: 'student' },
    });
    expect(bypass.statusCode).toBe(400);

    const cleared = await app.inject({
      method: 'PATCH',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: { employmentType: 'student', companyName: null },
    });
    expect(cleared.statusCode).toBe(200);
    expect(cleared.json().profile.companyName).toBeNull();

    const omitted = await app.inject({
      method: 'PATCH',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: { fullName: 'Updated Name' },
    });
    expect(omitted.statusCode).toBe(200);
    expect(omitted.json().profile.fullName).toBe('Updated Name');
    expect(omitted.json().profile.nationalId).toBe(NATIONAL_A);
    expect(omitted.json().profile.employmentType).toBe('student');
    expect(omitted.json().profile.biography).toBeNull();
  });

  it('enforces uniqueness and maps a concurrent conflict to a field error', async () => {
    const first = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload(),
    });
    expect(first.statusCode).toBe(201);

    const taken = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authB, 'content-type': 'application/json' },
      payload: validPayload({ mobile: '09122222222' }),
    });
    expect(taken.statusCode).toBe(409);
    expect(taken.json().fieldErrors[0].path).toBe('nationalId');

    await prisma.userProfile.deleteMany();
    const [left, right] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/profile',
        headers: { ...authA, 'content-type': 'application/json' },
        payload: validPayload({ nationalId: NATIONAL_B, mobile: '09123333333' }),
      }),
      app.inject({
        method: 'POST',
        url: '/profile',
        headers: { ...authB, 'content-type': 'application/json' },
        payload: validPayload({ nationalId: NATIONAL_B, mobile: '09124444444' }),
      }),
    ]);
    const statuses = [left.statusCode, right.statusCode].sort();
    expect(statuses).toEqual([201, 409]);
  });

  it('accepts multipart uploads, rejects spoofed files, and enforces ownership', async () => {
    const jpeg = await sharp({
      create: { width: 24, height: 24, channels: 3, background: { r: 1, g: 2, b: 3 } },
    })
      .jpeg()
      .toBuffer();
    const pdf = Buffer.from(
      `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>
endobj
trailer
<< /Root 1 0 R >>
%%EOF
`,
      'latin1',
    );

    const fields = {
      fullName: 'Profile User',
      mobile: '09121111111',
      nationalId: NATIONAL_A,
      birthDate: '1990-01-15',
      workExperience: '0',
      employmentType: 'freelancer',
      companyName: '',
      skills: JSON.stringify(['C++', 'React Native']),
      termsAcceptance: 'true',
    };

    const spoof = multipartBody(fields, [
      { field: 'profileImage', filename: 'photo.jpg', mime: 'image/jpeg', bytes: Buffer.from('not-an-image') },
    ]);
    const spoofed = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, ...spoof.headers },
      payload: spoof.payload,
    });
    expect(spoofed.statusCode).toBe(400);

    const good = multipartBody(fields, [
      { field: 'profileImage', filename: 'photo.jpg', mime: 'image/jpeg', bytes: jpeg },
      { field: 'resume', filename: 'resume.pdf', mime: 'application/pdf', bytes: pdf },
    ]);
    const created = await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, ...good.headers },
      payload: good.payload,
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().profile.profileImage).toBeTruthy();
    expect(created.json().profile.resume).toBeTruthy();

    const image = await app.inject({ method: 'GET', url: '/profile/files/image', headers: authA });
    expect(image.statusCode).toBe(200);
    const stolen = await app.inject({ method: 'GET', url: '/profile/files/image', headers: authB });
    expect(stolen.statusCode).toBe(404);

    const resume = await app.inject({ method: 'GET', url: '/profile/files/resume', headers: authA });
    expect(resume.statusCode).toBe(200);
    expect(String(resume.headers['content-disposition'])).toContain('attachment');

    const removed = await app.inject({
      method: 'PATCH',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: { resumeAction: 'remove' },
    });
    expect(removed.statusCode).toBe(200);
    expect(removed.json().profile.resume).toBeNull();

    const oversized = multipartBody(fields, [
      {
        field: 'profileImage',
        filename: 'photo.jpg',
        mime: 'image/jpeg',
        bytes: Buffer.concat([jpeg, Buffer.alloc(5 * 1024 * 1024)]),
      },
    ]);
    const tooBig = await app.inject({
      method: 'PATCH',
      url: '/profile',
      headers: { ...authA, ...oversized.headers },
      payload: oversized.payload,
    });
    expect(tooBig.statusCode).toBe(413);
    expect(tooBig.json().code).toBe('PAYLOAD_TOO_LARGE');

    const replacement = await sharp({
      create: { width: 16, height: 16, channels: 3, background: { r: 9, g: 8, b: 7 } },
    })
      .jpeg()
      .toBuffer();
    const replaceBody = multipartBody({}, [
      { field: 'profileImage', filename: 'next.jpg', mime: 'image/jpeg', bytes: replacement },
    ]);
    const replaced = await app.inject({
      method: 'PATCH',
      url: '/profile',
      headers: { ...authA, ...replaceBody.headers },
      payload: replaceBody.payload,
    });
    expect(replaced.statusCode).toBe(200);
    expect(replaced.json().profile.profileImage.originalFilename).toBe('next.jpg');
  });

  it('returns advisory availability after local format validation', async () => {
    await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload(),
    });

    const invalid = await app.inject({
      method: 'GET',
      url: '/profile/availability?field=nationalId&value=123',
      headers: authA,
    });
    expect(invalid.statusCode).toBe(400);

    const taken = await app.inject({
      method: 'GET',
      url: `/profile/availability?field=nationalId&value=${NATIONAL_A}`,
      headers: authB,
    });
    expect(taken.statusCode).toBe(200);
    expect(taken.json().available).toBe(false);

    const own = await app.inject({
      method: 'GET',
      url: `/profile/availability?field=nationalId&value=${NATIONAL_A}`,
      headers: authA,
    });
    expect(own.statusCode).toBe(200);
    expect(own.json().available).toBe(true);
  });

  it('does not change account identity on profile save', async () => {
    await app.inject({
      method: 'POST',
      url: '/profile',
      headers: { ...authA, 'content-type': 'application/json' },
      payload: validPayload(),
    });
    const me = await app.inject({ method: 'GET', url: '/auth/me', headers: authA });
    expect(me.json().email).toBe('profile.a@devlab.local');
    expect(me.json().mobile).toBe('+447911188001');
  });
});
