/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // @accountability/core ships as ESM; let Next transpile it from the workspace.
  transpilePackages: ["@accountability/core"],
};

export default nextConfig;
