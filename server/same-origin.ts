import type { IncomingMessage } from "node:http";

/**
 * Faux si un navigateur envoie la requête depuis une page d'un autre site. Le cookie `SameSite=Lax`
 * ne suffit pas : il part aussi depuis les autres applications du même domaine (app2.exemple.com).
 * Sans en-tête `Origin`, ce n'est pas une page web : rien à protéger.
 */
export function isSameOrigin({ headers }: Pick<IncomingMessage, "headers">): boolean {
  if (headers.origin === undefined) return true;
  try {
    return new URL(headers.origin).host === headers.host?.toLowerCase();
  } catch {
    return false; // "null" : page sans origine (iframe isolée, fichier local)
  }
}
