import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@purora/domain"],
  serverExternalPackages: ["firebase-admin", "sharp"],
  // Fonts and the logo tile are read from disk by the creative composer.
  outputFileTracingIncludes: { "/api/**/*": ["./src/server/assets/**/*", "./public/products/**/*"] },
  images: { remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }] },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
