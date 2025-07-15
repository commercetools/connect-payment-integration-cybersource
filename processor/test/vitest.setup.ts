import * as dotenv from "dotenv";

// Load environment variables for tests
dotenv.config({ path: ".env.test" });

// Set test environment
process.env.NODE_ENV = "test";

// Mock environment variables for tests
process.env.CTP_PROJECT_KEY = "test-project";
process.env.CTP_CLIENT_ID = "test-client-id";
process.env.CTP_CLIENT_SECRET = "test-client-secret";
process.env.CTP_AUTH_URL = "https://auth.europe-west1.gcp.commercetools.com";
process.env.CTP_API_URL = "https://api.europe-west1.gcp.commercetools.com";
process.env.CTP_SESSION_URL = "https://session.europe-west1.gcp.commercetools.com";
process.env.CTP_JWKS_URL = "https://mc-api.europe-west1.gcp.commercetools.com/.well-known/jwks.json";
process.env.CTP_JWT_ISSUER = "https://mc-api.europe-west1.gcp.commercetools.com";
process.env.CYBERSOURCE_MERCHANT_ID = "test-merchant";
process.env.CYBERSOURCE_KEY_ID = "test-key-id";
process.env.CYBERSOURCE_SECRET_KEY = "test-secret";
process.env.CYBERSOURCE_ENVIRONMENT = "test";
process.env.CYBERSOURCE_TARGET_ORIGIN = "http://localhost:3000";
