import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Admin forms upload images through Server Actions (Celebration Info
      // sends hero background + invitation together). The 1 MB default
      // rejected ordinary phone photos (413 → crash). Storage quotas still
      // apply on top; nginx allows 60 MB.
      bodySizeLimit: "25mb",
    },
  },
  // /api/public/** (see PUBLIC-API.md) is meant to be called directly from
  // frontend.our-venues.com, which runs on a different origin/port — the
  // browser blocks that without an explicit CORS allow. These routes have
  // no cookie/session auth (the guid is the only access control), so a
  // wildcard origin doesn't widen access to anything.
  // The celebration-site SPA's assets live under /site/ (frontend's Vite
  // `base`). In production nginx serves them before requests reach Next; for
  // local dev (and as a fallback) proxy them to the frontend server.
  async rewrites() {
    const origin = process.env.SITE_ORIGIN;
    return origin ? [{ source: "/site/:path*", destination: `${origin}/site/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: "/api/public/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
          // POST /api/public/live-events sends the guest token as a header.
          { key: "Access-Control-Allow-Headers", value: "Authorization, Content-Type, X-Checkin-Key" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
