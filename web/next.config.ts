import createNextIntlPlugin from "next-intl/plugin";
import type { NextConfig } from "next";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  turbopack: {
    root: __dirname,
  },
  images: {
    // Übungs-Thumbnails im Startseiten-Karussell (öffentlicher Bucket "exercises")
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/exercises/**" }],
  },
  serverExternalPackages: ['@temporalio/client', '@temporalio/core-bridge'],
};

export default withNextIntl(nextConfig);
