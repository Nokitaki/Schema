import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@dbml/core"],
  allowedDevOrigins: ["ph-pvw-easa"],
  devIndicators: false,
};

export default nextConfig;
