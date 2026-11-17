/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // `next dev` and `next build` both write to `.next` by default, so a production build
  // run while a dev server is up replaces the chunks it is serving and every asset 404s.
  // Separate directories mean the two can run side by side.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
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
