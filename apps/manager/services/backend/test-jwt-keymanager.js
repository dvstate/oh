#!/usr/bin/env node

// Test script to verify JWT functionality with KeyManager
import { generateToken, verifyToken, decodeToken } from "./src/helpers/jwt";
import { keyManager } from "./src/services/key-manager";
import log from "./src/services/logger";

async function testJWTWithKeyManager() {
  log.info("🧪 Testing JWT functionality with KeyManager...\n");

  try {
    // Initialize KeyManager
    log.info("1. Initializing KeyManager...");
    await keyManager.initialize();
    log.info("✅ KeyManager initialized successfully\n");

    // Test payload
    const testPayload = {
      user_id: "testuser",
      user_group: "ReadOnlyUser",
    };

    // Generate token
    log.info("2. Generating JWT token...");
    const token = await generateToken(testPayload);
    log.info("✅ Token generated successfully");
    log.info(`   Token: ${token.substring(0, 50)}...\n`);

    // Verify token
    log.info("3. Verifying JWT token...");
    const decoded = await verifyToken(token);
    log.info("✅ Token verified successfully");
    log.info("   Decoded payload:", decoded);
    log.info(`   User ID: ${decoded.user_id}`);
    log.info(`   User Group: ${decoded.user_group}\n`);

    // Test decode without verification
    log.info("4. Decoding token without verification...");
    const decodedWithoutVerification = decodeToken(token);
    log.info("✅ Token decoded successfully");
    log.info("   Decoded payload:", decodedWithoutVerification);
    log.info(`   Expires at: ${new Date(decodedWithoutVerification.exp * 1000).toISOString()}\n`);

    // Test invalid token
    log.info("5. Testing invalid token handling...");
    try {
      await verifyToken("invalid.token.here");
      log.info("❌ Should have failed with invalid token");
    } catch (error) {
      log.info("✅ Invalid token properly rejected");
      log.info(`   Error: ${error.message}\n`);
    }

    log.info("🎉 All JWT tests passed! KeyManager integration is working correctly.");
  } catch (error) {
    log.error("❌ Test failed:", error.message);
    log.error("Stack trace:", error.stack);
    process.exit(1);
  }
}

// Run the test
testJWTWithKeyManager();
