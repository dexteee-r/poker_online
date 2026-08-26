// Doit être chargé avant tout import qui lit process.env au niveau module (ex: jwt.ts) :
// Next.js charge .env pour ses propres routes API via app.prepare(), mais ce fichier
// importe jwt.ts directement (hors du bundle Next), donc trop tard sinon.
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { registerSocketHandlers } from "./socket-handlers";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server(httpServer);
  registerSocketHandlers(io);

  httpServer.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
