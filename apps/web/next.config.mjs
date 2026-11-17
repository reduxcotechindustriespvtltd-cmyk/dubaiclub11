/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Standalone output: the Docker image ships a server and its traced deps, not node_modules.
  output: 'standalone',
  // Next 14 reads this from `experimental`; at the top level it is ignored with a warning.
  experimental: {
    outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  },
  // The workspace packages ship TypeScript sources alongside their build output.
  transpilePackages: ['@gamezone/shared', '@gamezone/game-math'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};

export default nextConfig;
