import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The default corner covers the account details in the sidebar.
  devIndicators: { position: "bottom-right" },
};

export default nextConfig;
