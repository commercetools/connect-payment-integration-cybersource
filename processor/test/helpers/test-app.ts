import type { FastifyInstance } from "fastify";
import { setupFastify } from "../../src/server/server";
import { operationsRoute } from "../../src/routes/operation.route";
import { mockAuthHooks, mockPaymentService } from "./mock-auth";

/**
 * Create a Fastify instance for testing with real plugins
 * This helper creates a fresh Fastify instance for each test
 */
export const createTestApp = async (): Promise<FastifyInstance> => {
	const app = await setupFastify();
	
	// Register basic routes for unauthenticated testing
	await app.register(operationsRoute, {
		prefix: "/operations",
		paymentService: mockPaymentService,
		jwtAuthHook: {
			authenticate: () => async (_request: any, reply: any) => {
				reply.code(401).send({ error: "Unauthorized", message: "Authentication required" });
			}
		},
		oauth2AuthHook: {
			authenticate: () => async (_request: any, reply: any) => {
				reply.code(401).send({ error: "Unauthorized", message: "OAuth2 authentication required" });
			}
		},
		sessionHeaderAuthHook: {
			authenticate: () => async (_request: any, reply: any) => {
				reply.code(401).send({ error: "Unauthorized", message: "Session authentication required" });
			}
		},
		authorizationHook: {
			authorize: (..._scopes: string[]) => async (_request: any, reply: any) => {
				reply.code(403).send({ error: "Forbidden", message: "Insufficient permissions" });
			}
		},
	});
	
	await app.ready();
	return app;
};

/**
 * Create a test app with mocked authentication for testing authenticated endpoints
 */
export const createTestAppWithMocks = async (): Promise<FastifyInstance> => {
	const app = await setupFastify();
	
	// Register operations route with mocked dependencies
	await app.register(operationsRoute, {
		prefix: "/operations",
		paymentService: mockPaymentService,
		jwtAuthHook: mockAuthHooks.jwtAuthHook,
		oauth2AuthHook: mockAuthHooks.oauth2AuthHook,
		sessionHeaderAuthHook: mockAuthHooks.sessionHeaderAuthHook,
		authorizationHook: mockAuthHooks.authorizationHook,
	});
	
	await app.ready();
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
