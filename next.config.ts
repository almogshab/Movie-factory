import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native binaries and their own bundlers: must be loaded by Node, not bundled by Next.
  serverExternalPackages: ["@remotion/bundler", "@remotion/renderer", "@hyperframes/producer", "esbuild"],
};

export default nextConfig;
