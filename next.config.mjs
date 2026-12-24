/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  // Do not advertise the framework to scanners.
  poweredByHeader: false,
  // Turbopack is the default builder as of Next 16. It watches the module graph
  // rather than the whole tree, so the dev watch-ignore list the old webpack
  // config carried (photos, test-results, .next) is no longer needed.
  turbopack: {},
  images: {
    // Synced photos are served from this origin. Only the sample albums shown in
    // development are remote, so production accepts no remote host at all.
    remotePatterns:
      process.env.NODE_ENV === "development"
        ? [
            {
              protocol: "https",
              hostname: "lh3.googleusercontent.com",
              pathname: "/aida-public/**",
            },
          ]
        : [],
    // Enable modern image formats
    formats: ["image/avif", "image/webp"],
    // Local images are optimized by default
    unoptimized: false,
  },

  // Security headers
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "DENY",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      {
        // Admin pages must not be stored by browsers or shared caches.
        source: "/admin/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "no-store, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
