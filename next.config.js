/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // moved pages. Answered here, before any page code: on Vercel the pages' own redirects failed with a 500 (the wallet
  // library in _app cannot be loaded by the server functions)
  async redirects() {
    return [
      { source: "/badges", destination: "/hall?tab=badges", permanent: false },
      { source: "/missions", destination: "/hall?tab=missions", permanent: false },
      { source: "/siege", destination: "/siege/war", permanent: false },
      { source: "/admin", destination: "https://economy.rebelants.io/admin/playground", permanent: false },
    ];
  },
  webpack(config) {
    // The shared RAAP server modules use emitted .js import names. Resolve those
    // to their TypeScript sources during this existing Next.js build.
    config.resolve.extensionAlias = { ...(config.resolve.extensionAlias || {}), ".js": [".ts", ".js"] };
    return config;
  },
};
module.exports = nextConfig;
