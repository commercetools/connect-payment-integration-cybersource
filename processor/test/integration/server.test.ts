import { describe, it, expect, beforeEach, afterEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { createTestApp } from "../helpers/test-app";

describe("Fastify Server Integration Tests", () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    app = await createTestApp();
  });

  afterEach(async () => {
    await app.close();
  });

  it("should start the server successfully", async () => {
    expect(app).toBeDefined();
    expect(app.server).toBeDefined();
  });

  it("should handle CORS requests", async () => {
    const response = await app.inject({
      method: "OPTIONS",
      url: "/",
      headers: {
        "Access-Control-Request-Method": "GET",
        Origin: "http://localhost:3000",
      },
    });

    expect(response.statusCode).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe("*");
  });

  it("should return 404 for unknown routes", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/unknown-route",
    });

    expect(response.statusCode).toBe(404);
  });

  it("should handle health check endpoint if available", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/health",
    });

    expect([200, 404]).toContain(response.statusCode);
  });
});
