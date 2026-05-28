import jwt from "jsonwebtoken";
import { JWTPayload } from "@odyssey/shared/auth";
import { keyManager } from "../services/key-manager.js";
import { getEffectiveManagerId } from "../services/manager-id.js";
import config from "../config/index.js";
import log from "../services/logger.js";

// Use JWT_EXPIRES_IN if set, otherwise convert JWT_EXPIRATION_HOURS from config to hours format
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || `${config.auth.jwtExpirationHours}h`;

/**
 * Ensure KeyManager is initialized before use
 */
async function ensureKeyManagerInitialized(): Promise<void> {
  await keyManager.initialize();
}

/**
 * Generate a JWT token for a user using RSA private key
 */
export async function generateToken(payload: JWTPayload): Promise<string> {
  // Remove exp and iat from payload if they exist to let jwt.sign handle them
  const { exp, iat, ...cleanPayload } = payload;

  // Get the effective manager ID dynamically (from Redis, ENV, or default)
  const effectiveManagerId = await getEffectiveManagerId();

  // Add Health Manager ID as issuer if not already present
  const tokenPayload = {
    ...cleanPayload,
    iss: cleanPayload.iss || effectiveManagerId,
  };

  try {
    await ensureKeyManagerInitialized();
    const privateKey = keyManager.getPrivateKey();

    return jwt.sign(tokenPayload, privateKey, {
      algorithm: "RS256",
      expiresIn: JWT_EXPIRES_IN,
    } as jwt.SignOptions);
  } catch (error) {
    log.error("Failed to generate JWT token:", error);
    throw new Error("Failed to generate authentication token");
  }
}

/**
 * Verify and decode a JWT token using RSA public key
 */
export async function verifyToken(token: string): Promise<JWTPayload> {
  try {
    await ensureKeyManagerInitialized();
    const publicKey = keyManager.getPublicKey();

    const decoded = jwt.verify(token, publicKey, {
      algorithms: ["RS256"],
    }) as JWTPayload;

    return decoded;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error("Token has expired");
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new Error("Invalid token");
    }
    log.error("JWT verification failed:", error);
    throw new Error("Token verification failed");
  }
}

/**
 * Decode a token without verification (useful for debugging)
 */
export function decodeToken(token: string): JWTPayload | null {
  try {
    const decoded = jwt.decode(token) as JWTPayload | null;
    return decoded;
  } catch {
    return null;
  }
}
