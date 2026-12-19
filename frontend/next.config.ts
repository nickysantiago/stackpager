import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The default corner covers the account details in the sidebar.
  devIndicators: { position: "bottom-right" },
  // The dev server only trusts localhost by default, which breaks hot reload
  // when the app is opened from another machine. These cover home and office
  // networks. Add a hostname here if you reach it some other way.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
};

export default nextConfig;
