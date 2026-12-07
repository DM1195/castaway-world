import type { NextConfig } from "next";

// Who may show the world in a frame: itself, plus the origins in EMBED_ORIGINS (space-separated, for example
// "https://my-dashboard.vercel.app"). Anything that is not a plain http(s) origin is ignored.
export function frameAncestors(raw = process.env.EMBED_ORIGINS ?? ""): string {
  const origins = raw.split(/\s+/).filter((o) => /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(o));
  return ["frame-ancestors 'self'", ...origins].join(" ");
}

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  outputFileTracingIncludes: { "/**": ["./drizzle/**/*", "./puzzles/**/*", "./adapters/**/*"] },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: frameAncestors() },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
