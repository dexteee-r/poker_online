// Doit être chargé avant tout import qui lit process.env au niveau module (ex: db.ts, config.ts) :
// Next.js charge .env pour ses propres routes API via app.prepare(), mais ce fichier
// les importe directement (hors du bundle Next), donc trop tard sinon.
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { Server } from "socket.io";
import { authenticate } from "../src/lib/auth/authenticate";
import { CLIENT_IP_HEADER } from "../src/lib/auth/rate-limit";
import { prisma } from "../src/lib/db";
import { cancelGame, cancelInterruptedGames, openGame, settleGame } from "../src/lib/ledger";
import { getClientIp } from "./client-ip";
import { MAX_SOCKET_MESSAGE_BYTES, TRUSTED_PROXIES } from "./config";
import { assertSafeForProduction } from "./production-checks";
import { isSameOrigin } from "./same-origin";
import { registerSocketHandlers } from "./socket-handlers";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT) || 3000;

const app = next({ dev });
const handle = app.getRequestHandler();

async function start() {
  if (!dev) await assertSafeForProduction(prisma);
  await app.prepare();

  const refunded = await cancelInterruptedGames(prisma);
  if (refunded > 0) console.log(`> ${refunded} partie(s) interrompue(s), mises remboursées`);

  let warnedAboutProxy = false;
  const httpServer = createServer((req, res) => {
    if (!dev && TRUSTED_PROXIES === 0 && req.headers["x-forwarded-for"] && !warnedAboutProxy) {
      warnedAboutProxy = true;
      console.warn("> Requête passée par un proxy : règle TRUSTED_PROXIES, sinon tous les joueurs partagent la même limite de connexion.");
    }
    const changesData = req.method !== "GET" && req.method !== "HEAD";
    if (changesData && !isSameOrigin(req)) {
      res.writeHead(403, { "Content-Type": "application/json; charset=utf-8", Connection: "close" });
      res.end(JSON.stringify({ success: false, error: "Origine refusée. Derrière un proxy, il doit transmettre l'en-tête Host." }));
      return;
    }
    req.headers[CLIENT_IP_HEADER] = getClientIp(req, TRUSTED_PROXIES); // écrase une valeur envoyée par le client
    handle(req, res);
  });

  const io = new Server(httpServer, {
    maxHttpBufferSize: MAX_SOCKET_MESSAGE_BYTES,
    allowRequest: (req, callback) => callback(null, isSameOrigin(req)),
  });
  registerSocketHandlers(io, {
    openGame: (tableName, playerIds, buyIn) => openGame(prisma, tableName, playerIds, buyIn),
    settleGame: (outcome) => settleGame(prisma, outcome),
    cancelGame: (gameId) => cancelGame(prisma, gameId),
  }, (token) => authenticate(prisma, token));

  httpServer.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error(`> Démarrage refusé : ${error.message}`);
  process.exit(1);
});
