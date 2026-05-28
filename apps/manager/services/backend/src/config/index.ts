import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import log from "../services/logger.js";

// Get __dirname equivalent in ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from .env files only in development/testing
// In production, environment variables are provided by docker-compose
if (process.env.NODE_ENV !== "production") {
  const envFile = process.env.NODE_ENV === "testing" ? ".env.testing" : ".env.development";
  dotenv.config({ path: path.resolve(__dirname, "..", "..", envFile) });
}

interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  db: number;
}

interface ServerConfig {
  port: number;
  host: string;
  env: string;
}

interface AuthConfig {
  allowUserSignup: boolean;
  jwtExpirationHours: number;
  bcryptRounds: number;
  healthManagerId: string;
}

interface CorsConfig {
  origin: string | string[] | boolean;
  credentials: boolean;
  methods: string[];
  allowedHeaders: string[];
}

interface RateLimitConfig {
  enabled: boolean;
  windowMs: number;
  max: number;
}

interface AppConfig {
  name: string;
  version: string;
}

export interface Config {
  app: AppConfig;
  server: ServerConfig;
  redis: RedisConfig;
  auth: AuthConfig;
  cors: CorsConfig;
  rateLimit: RateLimitConfig;
  isDevelopment: boolean;
  isProduction: boolean;
  isTesting: boolean;
}

const config: Config = {
  app: {
    name: "odyssey-health-backend",
    version: process.env.npm_package_version || "0.0.1",
  },

  server: {
    port: parseInt(process.env.PORT || "3000", 10),
    host: process.env.HOST || "0.0.0.0",
    env: process.env.NODE_ENV || "development",
  },

  redis: {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379", 10),
    password: process.env.REDIS_PASSWORD,
    db: parseInt(process.env.REDIS_DB || "0", 10),
  },

  auth: {
    allowUserSignup: process.env.ALLOW_USER_SIGNUP === "true",
    jwtExpirationHours: parseInt(process.env.JWT_EXPIRATION_HOURS || "24", 10),
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || "10", 10),
    // Default manager ID - can be overridden via admin UI (stored in Redis)
    healthManagerId: process.env.HEALTH_MANAGER_ID || "manager",
  },

  cors: {
    origin: process.env.CORS_ORIGINS
      ? process.env.CORS_ORIGINS.split(",")
      : ["http://localhost:6500", "http://localhost:4321"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  },

  rateLimit: {
    enabled: process.env.API_RATE_LIMIT_ENABLED !== "false",
    windowMs: parseInt(process.env.API_RATE_LIMIT_WINDOW_MS || "60000", 10), // 1 minute
    max: parseInt(process.env.API_RATE_LIMIT_MAX_REQUESTS || "100", 10),
  },

  // Environment flags
  isDevelopment: process.env.NODE_ENV === "development",
  isProduction: process.env.NODE_ENV === "production",
  isTesting: process.env.NODE_ENV === "testing",
};

// Validate required configuration
function validateConfig(): void {
  const requiredEnvVars: string[] = [];

  const missingVars = requiredEnvVars.filter((varName) => !process.env[varName]);

  if (missingVars.length > 0) {
    log.error(`Missing required environment variables: ${missingVars.join(", ")}`);
    if (config.isProduction) {
      process.exit(1);
    }
  }
}

// Run validation
validateConfig();

export default config;
