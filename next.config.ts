import type { NextConfig } from "next";
import { gameServerFor } from "./lib/config";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The game server address, fixed into the pages at build time (see lib/config.ts).
  env: { GAME_SERVER_URL: gameServerFor(process.env) },
  // Lets phones on the same Wi-Fi open the dev server by its local IP address (dev only).
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
};

export default nextConfig;
