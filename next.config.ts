import type { NextConfig } from "next";
import { gameServerFor, waitForGameServer } from "./lib/config";

export default async function config(phase: string): Promise<NextConfig> {
  const server = gameServerFor(process.env);
  // A production build on Vercel goes live only once its game server is ready (see lib/config.ts).
  if (phase === "phase-production-build") await waitForGameServer(process.env, server);
  return {
    reactStrictMode: true,
    // The game server address, fixed into the pages at build time.
    env: { GAME_SERVER_URL: server },
    // Lets phones on the same Wi-Fi open the dev server by its local IP address (dev only).
    allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*", "*.local"],
  };
}
