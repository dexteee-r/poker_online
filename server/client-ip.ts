import type { IncomingMessage } from "node:http";

/**
 * Vraie adresse du client. `x-forwarded-for` est écrit par le client lui-même, sauf la partie
 * ajoutée à la fin par nos propres proxys : on ne lit que celle-là.
 * `trustedProxies` : nombre de proxys à nous devant le serveur (0 = accès direct).
 */
export function getClientIp(req: Pick<IncomingMessage, "headers" | "socket">, trustedProxies: number): string {
  const direct = req.socket.remoteAddress ?? "unknown";
  if (trustedProxies === 0) return direct;

  const chain = String(req.headers["x-forwarded-for"] ?? "")
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  return chain[chain.length - trustedProxies] ?? direct;
}
