const MAX_BODY_BYTES = 16 * 1024;

/**
 * Objet JSON d'une requête, ou null s'il est invalide ou trop gros. `request.json()` n'a aucune
 * limite : un inconnu pourrait remplir la mémoire du serveur avec un seul envoi.
 */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return typeof body === "object" && body !== null ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
