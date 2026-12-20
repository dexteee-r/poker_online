// Doit être chargé avant tout import qui lit process.env au niveau module (ex: jwt.ts) :
// Next.js charge .env pour ses propres routes API via app.prepare(), mais ce fichier
// importe jwt.ts directement (hors du bundle Next), donc trop tard sinon.
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { prisma } from "../src/lib/db";
import { cancelGame, cancelInterruptedGames, openGame, settleGame } from "../src/lib/ledger";
import { registerSocketHandlers } from "./socket-handlers";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(async () => {
  const refunded = await cancelInterruptedGames(prisma);
  if (refunded > 0) console.log(`> ${refunded} partie(s) interrompue(s), mises remboursées`);

  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  const io = new Server(httpServer);
  registerSocketHandlers(io, {
    openGame: (tableName, playerIds) => openGame(prisma, tableName, playerIds),
    settleGame: (outcome) => settleGame(prisma, outcome),
    cancelGame: (gameId) => cancelGame(prisma, gameId),
  });

  httpServer.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
