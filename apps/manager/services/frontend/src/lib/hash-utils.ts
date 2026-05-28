import type { HealthCheck } from "../types";

/**
 * Generates a SHA-256 hash for a health check configuration
 * Only includes functional fields that affect the health check behavior
 */
export async function generateHealthCheckHash(
  healthCheck: Omit<HealthCheck, "hash" | "lastModified">,
): Promise<string> {
  // Create canonical representation with only functional fields
  const canonical = {
    id: healthCheck.id,
    prettyName: healthCheck.prettyName,
    prettyDesc: healthCheck.prettyDesc,
    defaultStatus: healthCheck.defaultStatus,
    rules: healthCheck.rules || [],
    ruleEvaluation: healthCheck.ruleEvaluation,
  };

  // Sort keys for deterministic serialization
  const sortedKeys = Object.keys(canonical).sort();
  const sortedCanonical = sortedKeys.reduce((acc, key) => {
    acc[key] = canonical[key as keyof typeof canonical];
    return acc;
  }, {} as any);

  // Create deterministic JSON string
  const jsonString = JSON.stringify(sortedCanonical);

  // Generate SHA-256 hash
  const encoder = new TextEncoder();
  const data = encoder.encode(jsonString);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);

  // Convert to hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");

  return hashHex;
}

/**
 * Generates current timestamp in ISO format
 */
export function generateTimestamp(): string {
  return new Date().toISOString();
}

/**
 * Validates if a health check hash matches its current configuration
 */
export async function validateHealthCheckHash(healthCheck: HealthCheck): Promise<boolean> {
  const expectedHash = await generateHealthCheckHash(healthCheck);
  return expectedHash === healthCheck.hash;
}

/**
 * Creates a complete health check with hash and timestamp
 */
export async function createHealthCheckWithHash(
  healthCheckData: Omit<HealthCheck, "hash" | "lastModified">,
): Promise<HealthCheck> {
  const hash = await generateHealthCheckHash(healthCheckData);
  const lastModified = generateTimestamp();

  return {
    ...healthCheckData,
    hash,
    lastModified,
  };
}

/**
 * Updates a health check with new hash and timestamp
 */
export async function updateHealthCheckWithHash(
  existingHealthCheck: HealthCheck,
  updates: Partial<Omit<HealthCheck, "hash" | "lastModified">>,
): Promise<HealthCheck> {
  const updatedHealthCheck = {
    ...existingHealthCheck,
    ...updates,
  };

  // Remove hash and lastModified for hash generation
  const { hash: _, lastModified: __, ...dataForHash } = updatedHealthCheck;

  const newHash = await generateHealthCheckHash(dataForHash);
  const newTimestamp = generateTimestamp();

  return {
    ...updatedHealthCheck,
    hash: newHash,
    lastModified: newTimestamp,
  };
}
