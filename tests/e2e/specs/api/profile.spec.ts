import { test, expect, SEED_USERS } from '../../fixtures';

const NATIONAL_ID = '0013542419';

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    fullName: 'Ava Chen',
    mobile: '09121234567',
    nationalId: NATIONAL_ID,
    birthDate: '1990-01-15',
    workExperience: 0,
    employmentType: 'employed',
    companyName: 'DevLab',
    skills: ['TypeScript'],
    termsAcceptance: true,
    ...overrides,
  };
}

test.describe('API E2E — profile', () => {
  test('rejects unauthenticated profile reads', async ({ env }) => {
    const response = await fetch(`${env.API_URL}/profile`);
    expect(response.status).toBe(401);
  });

  test('completes, reloads, and rejects unknown fields', async ({ apiAs, db }) => {
    await db.prisma.userProfile.deleteMany({ where: { userId: SEED_USERS.ava.id } });
    const api = await apiAs(SEED_USERS.ava.id);

    const unknown = await api.post('/profile', {
      data: validPayload({ email: 'other@devlab.local', userId: SEED_USERS.marcus.id }),
    });
    expect(unknown.status()).toBe(400);

    const created = await api.post('/profile', { data: validPayload() });
    expect(created.status()).toBe(201);
    const body = await created.json();
    expect(body.profile.mobile).toBe('+989121234567');
    expect(body.profile.workExperience).toBe(0);
    expect(body.account.email).toContain('ava.chen@devlab.local');

    const reloaded = await api.get('/profile');
    expect(reloaded.status()).toBe(200);
    expect((await reloaded.json()).profile.nationalId).toBe(NATIONAL_ID);

    const bypass = await api.patch('/profile', { data: { employmentType: 'student' } });
    expect(bypass.status()).toBe(400);
  });
});
