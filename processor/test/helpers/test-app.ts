import type { FastifyInstance } from "fastify";
import { setupFastify } from "../../src/server/server";

/**
 * Create a Fastify instance for testing
 * This helper creates a fresh Fastify instance for each test
 */
export const createTestApp = async (): Promise<FastifyInstance> => {
	const app = await setupFastify();
	return app;
};

/**
 * Helper to inject requests into Fastify for testing
 * @param app - Fastify instance
 * @param options - Request options
 */
export const injectRequest = async (
	app: FastifyInstance,
	options: {
		method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
		url: string;
		payload?: string | Buffer | object;
		headers?: Record<string, string>;
	},
) => {
	return app.inject({
		method: options.method,
		url: options.url,
		payload: options.payload,
		headers: {
			"content-type": "application/json",
			...options.headers,
		},
	});
};
