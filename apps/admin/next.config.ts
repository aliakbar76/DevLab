import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@devlab/ui', '@devlab/contracts', '@devlab/i18n'],
};

export default nextConfig;
