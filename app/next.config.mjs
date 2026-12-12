/** @type {import('next').NextConfig} */
const nextConfig = {
  // This repo is its own workspace root (the stray ~/package-lock.json confused Next).
  outputFileTracingRoot: new URL(".", import.meta.url).pathname,
  transpilePackages: ["imperfect-graphics"],
};
export default nextConfig;
