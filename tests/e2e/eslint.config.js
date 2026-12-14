import { baseConfig } from '@devlab/eslint-config/base';

export default [
  ...baseConfig,
  {
    ignores: [
      'playwright-report/**',
      'test-results/**',
      'evidence/**',
      'blob-report/**',
      'scripts/**/*.mjs',
    ],
  },
];

