/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  webpack: (config) => {
    // Canvas is not needed in browser client bundles
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    config.resolve.extensions = [
      ".tsx",
      ".ts",
      ".jsx",
      ".js",
      ".mjs",
      ".json",
      ...(config.resolve.extensions || []),
    ];
    return config;
  },
};

export default nextConfig;
