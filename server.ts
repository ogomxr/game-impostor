// One Node server for the Next.js app and the socket.io game server, on the same port.
// Development: npm run dev. Production: npm run build, then npm start.

import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import next from "next";
import { startRooms } from "./server/rooms";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;
const host = process.env.HOST || "0.0.0.0"; // listen on the local network too, so phones can join

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => handle(req, res));
  startRooms(httpServer);
  httpServer.listen(port, host, () => {
    console.log(`> Ready on http://localhost:${port}`);
    if (!dev) return;
    for (const list of Object.values(networkInterfaces())) {
      for (const a of list ?? []) {
        if (a.family === "IPv4" && !a.internal) console.log(`> On your Wi-Fi: http://${a.address}:${port}`);
      }
    }
  });
});
