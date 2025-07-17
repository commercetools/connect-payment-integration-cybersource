import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { createTestAppWithMocks } from "../helpers/test-app";

describe("Operation Routes With Authentication Tests", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await createTestAppWithMocks();
  });

  afterEach(async () => {
    await app.close();
  });

  describe("GET /operations/config", () => {
    it("should return config with valid session", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/operations/config",
        headers: {
          "x-session-id": "valid-session-id",
        },
      });

      const responseJson = await response.json();
      expect(response.statusCode).toBe(200);
      expect(responseJson).toHaveProperty("clientKey");
      expect(responseJson).toHaveProperty("environment");
      expect(responseJson).toHaveProperty("merchantId");
      expect(responseJson.environment).toBe("test");
    });
  });

  describe("GET /operations/status", () => {
    it("should return status with valid session", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/operations/status",
        headers: {
          "x-session-id": "valid-session-id",
        },
      });

      const responseJson = await response.json();
      expect(response.statusCode).toBe(200);
      expect(responseJson).toHaveProperty("status");
      expect(responseJson).toHaveProperty("timestamp");
      expect(responseJson).toHaveProperty("version");
      expect(responseJson).toHaveProperty("checks");
      expect(responseJson.status).toBe("UP");
      expect(Array.isArray(responseJson.checks)).toBe(true);
    });
  });

  describe("GET /operations/payment-components", () => {
    it("should return payment components with valid JWT", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/operations/payment-components",
        headers: {
          "authorization": "Bearer valid-jwt-token",
        },
      });

      const responseJson = await response.json();
      expect(response.statusCode).toBe(200);
      expect(responseJson).toHaveProperty("components");
      expect(responseJson).toHaveProperty("dropins");
      expect(Array.isArray(responseJson.components)).toBe(true);
      expect(Array.isArray(responseJson.dropins)).toBe(true);
      expect(responseJson.components.length).toBeGreaterThan(0);
    });
  });

  describe("POST /operations/payment-intents/:id", () => {
    it("should process payment intent with valid OAuth2 token", async () => {
      const paymentData = {
        actions: [
          {
            action: "capturePayment",
            amount: {
              currencyCode: "USD",
              centAmount: 1000
            },
            merchantReference: "test-reference-123"
          }
        ]
      };

      const response = await app.inject({
        method: "POST",
        url: "/operations/payment-intents/test-payment-id",
        payload: paymentData,
        headers: {
          "content-type": "application/json",
          "authorization": "Bearer valid-oauth2-token",
        },
      });

      const responseJson = await response.json();
      expect(response.statusCode).toBe(200);
      expect(responseJson).toHaveProperty("outcome");
      expect(responseJson.outcome).toBe("received");
    });

    it("should validate required fields in request body", async () => {
      const invalidPaymentData = {
        // Missing required fields
      };

      const response = await app.inject({
        method: "POST",
        url: "/operations/payment-intents/test-payment-id",
        payload: invalidPaymentData,
        headers: {
          "content-type": "application/json",
          "authorization": "Bearer valid-oauth2-token",
        },
      });

      // Should return validation error
      expect([400, 422]).toContain(response.statusCode);
    });
  });
});