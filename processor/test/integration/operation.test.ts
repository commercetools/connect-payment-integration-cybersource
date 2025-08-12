import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestApp } from "../helpers/test-app";

describe("Operation Routes Integration Tests", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it("should return 401 for unauthenticated config request", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/operations/config",
    });

    expect(response.statusCode).toBe(401);
    const responseJson = await response.json();
    expect(responseJson.error).toBe("Unauthorized");
  });

  it("should return 401 for unauthenticated status request", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/operations/status",
    });

    expect(response.statusCode).toBe(401);
    const responseJson = await response.json();
    expect(responseJson.error).toBe("Unauthorized");
  });

  it("should return 401 for unauthenticated payment-components request", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/operations/payment-components",
    });

    expect(response.statusCode).toBe(401);
    const responseJson = await response.json();
    expect(responseJson.error).toBe("Unauthorized");
  });

  it("should handle invalid session header for config", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/operations/config",
      headers: {
        "x-session-id": "invalid-session-id",
      },
    });

    // Should return 401 due to invalid session
    expect(response.statusCode).toBe(401);
    const responseJson = await response.json();
    expect(responseJson.error).toBe("Unauthorized");
  });

  it("should handle POST to payment-intents endpoint validation", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/operations/payment-intents/test-payment-id",
      payload: {
        amount: {
          currencyCode: "USD",
          centAmount: 1000,
        },
        reference: "test-reference",
        // Missing required 'actions' field
      },
      headers: {
        "content-type": "application/json",
      },
    });

    // Should return 400 due to validation error (missing required fields)
    expect(response.statusCode).toBe(400);
    const responseJson = await response.json();
    expect(responseJson).toHaveProperty("error");
    expect(responseJson.error).toBe("RequiredField");
  });
});
