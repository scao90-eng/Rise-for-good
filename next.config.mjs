/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Il PDF firmato (con l'immagine della firma) arriva come stringa base64.
    serverActions: { bodySizeLimit: '4mb' },
    // Il logo viene letto da disco per i PDF generati sul server.
    outputFileTracingIncludes: { '/**': ['./public/luce-logo.jpg'] },
  },
};

export default nextConfig;
