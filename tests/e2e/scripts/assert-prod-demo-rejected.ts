import { loadEnvConfig } from '../../../apps/api/src/config/env.ts';

try {
  loadEnvConfig({
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://devlab_e2e:devlab_e2e@localhost:5435/devlab_e2e',
    API_PORT: '4500',
    JWT_SECRET: 'short',
  });
  console.log('UNEXPECTED_SUCCESS');
  process.exit(2);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  if (!message.includes('JWT_SECRET')) {
    console.error(message);
    process.exit(3);
  }
  console.log('REJECTED_AS_EXPECTED');
}
