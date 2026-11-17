/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  // `next dev` and `next build` both write to `.next` by default, so a production build
  // run while a dev server is up replaces the chunks it is serving and every asset 404s.
  // Separate directories mean the two can run side by side.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  output: 'standalone',
  // Next 14 reads this from `experimental`; at the top level it is ignored with a warning.
  experimental: {
    outputFileTracingRoot: new URL('../../', import.meta.url).pathname,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          // The admin panel is never embedded anywhere and never indexed.
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
        ],
      },
    ];
  },
};
