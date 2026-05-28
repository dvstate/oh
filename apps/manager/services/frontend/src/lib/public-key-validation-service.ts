import logger from "./logger";

export class PublicKeyValidationService {
  /**
   * Validate public key format
   */
  validatePublicKey(publicKey: string): boolean {
    const pemRegex = /^-----BEGIN PUBLIC KEY-----\n[\s\S]+\n-----END PUBLIC KEY-----$/;
    return pemRegex.test(publicKey.trim());
  }

  /**
   * Format public key for display (truncated)
   */
  formatPublicKeyForDisplay(publicKey: string, maxLength: number = 32): string {
    if (!publicKey) return "";

    // Extract the base64 content between the PEM headers
    const base64Content = publicKey
      .replace(/-----BEGIN PUBLIC KEY-----/, "")
      .replace(/-----END PUBLIC KEY-----/, "")
      .replace(/\s/g, "");

    return base64Content.substring(0, maxLength) + (base64Content.length > maxLength ? "..." : "");
  }

  /**
   * Get validation error message
   */
  getValidationError(publicKey: string): string | null {
    if (!publicKey.trim()) {
      return "Public key is required";
    }

    if (!this.validatePublicKey(publicKey)) {
      return "Invalid public key format. Expected PEM format starting with '-----BEGIN PUBLIC KEY-----'";
    }

    return null;
  }

  /**
   * Clean and normalize public key format
   */
  normalizePublicKey(publicKey: string): string {
    return publicKey.trim();
  }
}

export const publicKeyValidationService = new PublicKeyValidationService();
