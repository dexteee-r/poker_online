import { SignJWT, jwtVerify } from "jose";
import { getJwtSecret } from "./secret";

export interface JwtPayload {
  sub: string; // user id
  email: string;
  name: string;
  role: string;
  pwd: string; // empreinte du mot de passe, voir authenticate.ts
}

export async function signToken(payload: JwtPayload): Promise<string> {
  return new SignJWT(payload as unknown as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifyToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return payload as unknown as JwtPayload;
  } catch {
    return null;
  }
}
