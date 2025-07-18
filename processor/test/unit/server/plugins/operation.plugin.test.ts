import { describe, it, expect, beforeEach, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import operationPlugin from "../../../../src/server/plugins/operation.plugin";
import { paymentSDK } from "../../../../src/payment-sdk";
import { operationsRoute } from "../../../../src/routes/operation.route";
import { app } from "../../../../src/server/app";

// Mock dependencies
vi.mock("../../../../src/payment-sdk");
vi.mock("../../../../src/routes/operation.route");
vi.mock("../../../../src/server/app");

describe("OperationPlugin", () => {
	let mockServer: FastifyInstance;
	let mockPaymentSDK: typeof paymentSDK;
	let mockApp: typeof app;

	beforeEach(() => {
		vi.clearAllMocks();

		// Mock FastifyInstance
		mockServer = {
			register: vi.fn().mockResolvedValue(undefined),
		} as unknown as FastifyInstance;

		// Mock PaymentSDK
		mockPaymentSDK = {
			jwtAuthHookFn: {
				authenticate: vi.fn(),
			},
			oauth2AuthHookFn: {
				authenticate: vi.fn(),
			},
			sessionHeaderAuthHookFn: {
				authenticate: vi.fn(),
			},
			authorityAuthorizationHookFn: {
				authorize: vi.fn(),
			},
		} as any;

		// Mock App
		mockApp = {
			services: {
				paymentService: {
					config: vi.fn(),
					status: vi.fn(),
					capturePayment: vi.fn(),
					cancelPayment: vi.fn(),
					refundPayment: vi.fn(),
				},
			},
		} as any;

		vi.mocked(paymentSDK).jwtAuthHookFn = mockPaymentSDK.jwtAuthHookFn;
		vi.mocked(paymentSDK).oauth2AuthHookFn = mockPaymentSDK.oauth2AuthHookFn;
		vi.mocked(paymentSDK).sessionHeaderAuthHookFn = mockPaymentSDK.sessionHeaderAuthHookFn;
		vi.mocked(paymentSDK).authorityAuthorizationHookFn = mockPaymentSDK.authorityAuthorizationHookFn;
		vi.mocked(app).services = mockApp.services;
	});

	describe("plugin registration", () => {
		it("should register operations route with correct configuration", async () => {
			await operationPlugin(mockServer);

			expect(mockServer.register).toHaveBeenCalledTimes(1);
			expect(mockServer.register).toHaveBeenCalledWith(
				operationsRoute,
				{
					prefix: "/operations",
					paymentService: mockApp.services.paymentService,
					jwtAuthHook: mockPaymentSDK.jwtAuthHookFn,
					oauth2AuthHook: mockPaymentSDK.oauth2AuthHookFn,
					sessionHeaderAuthHook: mockPaymentSDK.sessionHeaderAuthHookFn,
					authorizationHook: mockPaymentSDK.authorityAuthorizationHookFn,
				},
			);
		});

		it("should handle registration errors", async () => {
			const registrationError = new Error("Registration failed");
			vi.mocked(mockServer.register).mockRejectedValue(registrationError);

			await expect(operationPlugin(mockServer)).rejects.toThrow(
				"Registration failed",
			);
		});

		it("should use correct prefix for operations routes", async () => {
			await operationPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			expect(registerCall[1]).toHaveProperty("prefix", "/operations");
		});

		it("should pass all required authentication hooks", async () => {
			await operationPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			const options = registerCall[1];

			expect(options).toHaveProperty("jwtAuthHook", mockPaymentSDK.jwtAuthHookFn);
			expect(options).toHaveProperty("oauth2AuthHook", mockPaymentSDK.oauth2AuthHookFn);
			expect(options).toHaveProperty("sessionHeaderAuthHook", mockPaymentSDK.sessionHeaderAuthHookFn);
			expect(options).toHaveProperty("authorizationHook", mockPaymentSDK.authorityAuthorizationHookFn);
		});

		it("should pass payment service from app", async () => {
			await operationPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			const options = registerCall[1];

			expect(options).toHaveProperty("paymentService", mockApp.services.paymentService);
		});
	});

	describe("plugin function signature", () => {
		it("should be an async function", () => {
			expect(operationPlugin).toBeInstanceOf(Function);
			expect(operationPlugin.constructor.name).toBe("AsyncFunction");
		});

		it("should accept FastifyInstance parameter", () => {
			expect(operationPlugin.length).toBe(1);
		});

		it("should return a Promise", () => {
			const result = operationPlugin(mockServer);
			expect(result).toBeInstanceOf(Promise);
		});
	});

	describe("dependencies", () => {
		it("should use operations route", async () => {
			await operationPlugin(mockServer);

			expect(mockServer.register).toHaveBeenCalledWith(
				operationsRoute,
				expect.any(Object),
			);
		});

		it("should use payment service from app.services", async () => {
			await operationPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			expect(registerCall[1].paymentService).toBe(mockApp.services.paymentService);
		});

		it("should use all auth hooks from paymentSDK", async () => {
			await operationPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			const options = registerCall[1];

			expect(options.jwtAuthHook).toBe(mockPaymentSDK.jwtAuthHookFn);
			expect(options.oauth2AuthHook).toBe(mockPaymentSDK.oauth2AuthHookFn);
			expect(options.sessionHeaderAuthHook).toBe(mockPaymentSDK.sessionHeaderAuthHookFn);
			expect(options.authorizationHook).toBe(mockPaymentSDK.authorityAuthorizationHookFn);
		});
	});

	describe("integration", () => {
		it("should work with real Fastify instance structure", async () => {
			const realishServer = {
				register: vi.fn().mockResolvedValue(undefined),
				addHook: vi.fn(),
				addSchema: vi.fn(),
				route: vi.fn(),
			} as unknown as FastifyInstance;

			await operationPlugin(realishServer);

			expect(realishServer.register).toHaveBeenCalled();
		});

		it("should handle when app.services is undefined", async () => {
			const originalServices = app.services;
			vi.mocked(app).services = undefined as any;

			try {
				await expect(operationPlugin(mockServer)).rejects.toThrow(
					"Cannot read properties of undefined (reading 'paymentService')",
				);
			} finally {
				vi.mocked(app).services = originalServices;
			}
		});

		it("should handle when paymentSDK hooks are undefined", async () => {
			const originalJwtHook = paymentSDK.jwtAuthHookFn;
			vi.mocked(paymentSDK).jwtAuthHookFn = undefined as any;

			try {
				await operationPlugin(mockServer);

				const registerCall = vi.mocked(mockServer.register).mock.calls[0];
				expect(registerCall[1].jwtAuthHook).toBeUndefined();
			} finally {
				vi.mocked(paymentSDK).jwtAuthHookFn = originalJwtHook;
			}
		});
	});

	describe("configuration completeness", () => {
		it("should provide all required configuration options", async () => {
			await operationPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			const options = registerCall[1];

			const requiredOptions = [
				"prefix",
				"paymentService",
				"jwtAuthHook",
				"oauth2AuthHook",
				"sessionHeaderAuthHook",
				"authorizationHook",
			];

			requiredOptions.forEach(option => {
				expect(options).toHaveProperty(option);
			});
		});

		it("should not include unexpected options", async () => {
			await operationPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			const options = registerCall[1];

			const expectedOptions = [
				"prefix",
				"paymentService",
				"jwtAuthHook",
				"oauth2AuthHook",
				"sessionHeaderAuthHook",
				"authorizationHook",
			];

			const actualOptions = Object.keys(options);
			expect(actualOptions.sort()).toEqual(expectedOptions.sort());
		});
	});
});