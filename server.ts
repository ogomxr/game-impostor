// The socket.io game server, and (unless SOCKET_ONLY=1) the Next.js pages on the same port.
//   npm run dev            development, pages + game server
//   npm start              production, pages + game server (after npm run build)
//   npm run start:server   production, game server only (SOCKET_ONLY=1), for when the pages are hosted
//                          elsewhere, e.g. on Vercel. Needs no build.
//
// Environment:
//   PORT              port to listen on (default 3000)
//   ALLOWED_ORIGINS   sites whose pages may connect, comma-separated, * matches one name part,
//                     e.g. "https://ominigames.vercel.app,https://impostor-*-ogomxr.vercel.app".
//                     Unset: any site may connect (fine when pages and server share one address).
//                     An entry that isn't a site address stops the server with an error.

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import { GAME_VERSION } from "./lib/protocol";
import { startRooms } from "./server/rooms";

const dev = process.env.NODE_ENV !== "production";
const socketOnly = process.env.SOCKET_ONLY === "1";
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "0.0.0.0"; // listen on the local network too, so phones can join
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "").split(",").filter((o) => o.trim());

async function main() {
  let pages: ((req: IncomingMessage, res: ServerResponse) => Promise<void>) | null = null;
  if (!socketOnly) {
    const { default: next } = await import("next");
    const app = next({ dev });
    await app.prepare();
    pages = app.getRequestHandler();
  }

  const httpServer = createServer((req, res) => {
    // Only this server answers here (Next.js alone, e.g. on Vercel, returns 404), so hosts and
    // smoke tests can check that the game server is really running.
    if (req.url === "/healthz") return void res.writeHead(200, { "content-type": "text/plain" }).end("ok");
    // Which game server this is, so the live check can tell whether Render has deployed the latest one.
    if (req.url === "/version") {
      const about = { version: GAME_VERSION, commit: process.env.RENDER_GIT_COMMIT ?? null }; // Render sets the commit
      return void res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(about));
    }
    if (pages) return void pages(req, res);
    res.writeHead(404, { "content-type": "text/plain" }).end("Impostor game server. The game itself is on its website.");
  });
  startRooms(httpServer, { allowedOrigins });

  httpServer.listen(port, host, () => {
    console.log(`> ${socketOnly ? "Game server" : "Ready"} on http://localhost:${port}`);
    if (allowedOrigins.length) console.log(`> Accepting pages from: ${allowedOrigins.map((o) => o.trim()).join(", ")}`);
    if (!dev) return;
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) {
        if (a.family === "IPv4" && !a.internal) console.log(`> On your Wi-Fi: http://${a.address}:${port}`);
      }
    }
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
