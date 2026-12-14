/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // PDF firmato (base64) e fatture delle spese caricate (max 4 MB).
    serverActions: { bodySizeLimit: '5mb' },
    // Il logo viene letto da disco per i PDF generati sul server.
    outputFileTracingIncludes: { '/**': ['./public/luce-logo.jpg'] },
  },
};

export default nextConfig;
