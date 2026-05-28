import fs from "fs/promises";
import { generateKeyPairSync, KeyPairSyncResult } from "crypto";
import path from "path";
import { fileURLToPath } from "url";
import log from "../services/logger.js";

// Determine __dirname in ES module context
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Default keys directory - can be overridden by environment variable
const KEYS_DIR = process.env.KEYS_DIR || path.join(__dirname, "../../keys");
const PRIVATE_KEY_PATH = path.join(KEYS_DIR, "private.pem");
const PUBLIC_KEY_PATH = path.join(KEYS_DIR, "public.pem");

interface KeyInfo {
  keysDirectory: string;
  privateKeyPath?: string;
  publicKeyPath?: string;
  createdAt?: Date;
  modifiedAt?: Date;
  publicKey?: string;
  error?: string;
}

interface RegenerateKeysResponse {
  message: string;
  publicKey: string;
}

class KeyManager {
  private privateKey: string | null = null;
  private publicKey: string | null = null;
  private initialized: boolean = false;

  /**
   * Initialize the key manager - load existing keys or generate new ones
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    try {
      // Ensure keys directory exists
      await fs.mkdir(KEYS_DIR, { recursive: true });

      // Try to load existing keys
      await this.loadKeys();
    } catch (error) {
      log.info("📝 No existing keys found, generating new RSA key pair...");
      await this.generateKeys();
    }

    this.initialized = true;
  }

  /**
   * Load existing RSA keys from disk
   */
  private async loadKeys(): Promise<void> {
    try {
      this.privateKey = await fs.readFile(PRIVATE_KEY_PATH, "utf8");
      this.publicKey = await fs.readFile(PUBLIC_KEY_PATH, "utf8");
      log.info("🔑 Loaded existing RSA keys from disk");
    } catch (error) {
      throw new Error("Keys not found");
    }
  }

  /**
   * Generate new RSA key pair and save to disk
   */
  private async generateKeys(): Promise<void> {
    const { privateKey, publicKey }: KeyPairSyncResult<string, string> = generateKeyPairSync("rsa", {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: "spki",
        format: "pem",
      },
      privateKeyEncoding: {
        type: "pkcs8",
        format: "pem",
      },
    });

    // Save keys to disk
    await fs.writeFile(PRIVATE_KEY_PATH, privateKey, "utf8");
    await fs.writeFile(PUBLIC_KEY_PATH, publicKey, "utf8");

    // Set permissions (read/write for owner only)
    await fs.chmod(PRIVATE_KEY_PATH, 0o600);
    await fs.chmod(PUBLIC_KEY_PATH, 0o644);

    this.privateKey = privateKey;
    this.publicKey = publicKey;

    log.info("✅ Generated and saved new RSA key pair");
  }

  /**
   * Regenerate RSA keys (called from admin endpoint)
   */
  async regenerateKeys(): Promise<RegenerateKeysResponse> {
    log.info("🔄 Regenerating RSA key pair...");
    await this.generateKeys();

    if (!this.publicKey) {
      throw new Error("Failed to generate public key");
    }

    return {
      message: "RSA key pair regenerated successfully",
      publicKey: this.publicKey,
    };
  }

  /**
   * Get the private key for signing
   */
  getPrivateKey(): string {
    if (!this.initialized) {
      throw new Error("KeyManager not initialized. Call initialize() first.");
    }
    if (!this.privateKey) {
      throw new Error("Private key not available");
    }
    return this.privateKey;
  }

  /**
   * Get the public key for verification
   */
  getPublicKey(): string {
    if (!this.initialized) {
      throw new Error("KeyManager not initialized. Call initialize() first.");
    }
    if (!this.publicKey) {
      throw new Error("Public key not available");
    }
    return this.publicKey;
  }

  /**
   * Get key information (for admin endpoint)
   */
  async getKeyInfo(): Promise<KeyInfo> {
    if (!this.initialized) {
      await this.initialize();
    }

    try {
      const stats = await fs.stat(PRIVATE_KEY_PATH);
      return {
        keysDirectory: KEYS_DIR,
        privateKeyPath: PRIVATE_KEY_PATH,
        publicKeyPath: PUBLIC_KEY_PATH,
        createdAt: stats.birthtime,
        modifiedAt: stats.mtime,
        publicKey: this.publicKey || undefined,
      };
    } catch (error) {
      return {
        keysDirectory: KEYS_DIR,
        error: "Keys not found",
      };
    }
  }
}

// Export singleton instance
export const keyManager = new KeyManager();
