import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: ['@devlab/ui', '@devlab/contracts', '@devlab/i18n'],
};

export default nextConfig;
