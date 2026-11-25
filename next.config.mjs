/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Next.js guesses the workspace root from nearby lockfiles and guessed wrong
  // here, which pulls unrelated files into the deployment's file trace.
  outputFileTracingRoot: import.meta.dirname,
  serverExternalPackages: ['tesseract.js', 'pdf-parse'],
  // The avatar route reads team logos from `public/team-logos` by a path built
  // at request time, which the file trace cannot follow, so they are named here
  // or none of them reach the deployment.
  outputFileTracingIncludes: {
    '/api/avatar/[team]': ['./public/team-logos/**'],
  },
  experimental: {
    optimizePackageImports: ['recharts', 'framer-motion'],
  },
};

export default nextConfig;
