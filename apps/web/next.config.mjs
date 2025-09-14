/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: { allowedOrigins: ["localhost:3000"] }
  },
  transpilePackages: ["@repo/shared"],
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: true }
};

export default nextConfig;
