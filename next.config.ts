import type { NextConfig } from "next";

const WS_HOST = process.env.WS_HOST ?? "127.0.0.1";
const WS_PORT = process.env.WS_PORT ?? "1234";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `http://${WS_HOST}:${WS_PORT}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
