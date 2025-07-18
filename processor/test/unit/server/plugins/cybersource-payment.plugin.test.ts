import { describe, it, expect, beforeEach, vi, type MockedFunction } from "vitest";
import type { FastifyInstance } from "fastify";
import cybersourcePaymentPlugin from "../../../../src/server/plugins/cybersource-payment.plugin";
import { paymentSDK } from "../../../../src/payment-sdk";
import { cybersourcePaymentRoutes } from "../../../../src/routes/cybersource-payment.route";
import CybersourcePaymentService from "../../../../src/services/cybersource-payment.service";

// Mock dependencies
vi.mock("../../../../src/payment-sdk");
vi.mock("../../../../src/routes/cybersource-payment.route");
vi.mock("../../../../src/services/cybersource-payment.service");

describe("CybersourcePaymentPlugin", () => {
	let mockServer: FastifyInstance;
	let mockPaymentSDK: typeof paymentSDK;

	beforeEach(() => {
		vi.clearAllMocks();

		// Mock FastifyInstance
		mockServer = {
			register: vi.fn().mockResolvedValue(undefined),
		} as unknown as FastifyInstance;

		// Mock PaymentSDK
		mockPaymentSDK = {
			ctCartService: {
				getCart: vi.fn(),
				getPaymentAmount: vi.fn(),
				addPayment: vi.fn(),
			},
			ctPaymentService: {
				getPayment: vi.fn(),
				createPayment: vi.fn(),
				updatePayment: vi.fn(),
			},
			sessionHeaderAuthHookFn: {
				authenticate: vi.fn(),
			},
			sessionQueryParamAuthHookFn: {
				authenticate: vi.fn(),
			},
		} as any;

		vi.mocked(paymentSDK).ctCartService = mockPaymentSDK.ctCartService;
		vi.mocked(paymentSDK).ctPaymentService = mockPaymentSDK.ctPaymentService;
		vi.mocked(paymentSDK).sessionHeaderAuthHookFn = mockPaymentSDK.sessionHeaderAuthHookFn;
		vi.mocked(paymentSDK).sessionQueryParamAuthHookFn = mockPaymentSDK.sessionQueryParamAuthHookFn;
	});

	describe("plugin registration", () => {
		it("should register cybersource payment routes with correct configuration", async () => {
			await cybersourcePaymentPlugin(mockServer);

			expect(mockServer.register).toHaveBeenCalledTimes(1);
			expect(mockServer.register).toHaveBeenCalledWith(
				cybersourcePaymentRoutes,
				{
					prefix: "/",
					paymentService: expect.any(CybersourcePaymentService),
					sessionHeaderAuthHook: mockPaymentSDK.sessionHeaderAuthHookFn,
					sessionQueryParamAuthHook: mockPaymentSDK.sessionQueryParamAuthHookFn,
				},
			);
		});

		it("should create CybersourcePaymentService with correct dependencies", async () => {
			await cybersourcePaymentPlugin(mockServer);

			expect(CybersourcePaymentService).toHaveBeenCalledWith({
				ctCartService: mockPaymentSDK.ctCartService,
				ctPaymentService: mockPaymentSDK.ctPaymentService,
			});
		});

		it("should handle registration errors", async () => {
			const registrationError = new Error("Registration failed");
			vi.mocked(mockServer.register).mockRejectedValue(registrationError);

			await expect(cybersourcePaymentPlugin(mockServer)).rejects.toThrow(
				"Registration failed",
			);
		});

		it("should use correct prefix for routes", async () => {
			await cybersourcePaymentPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			expect(registerCall[1]).toHaveProperty("prefix", "/");
		});

		it("should pass authentication hooks to routes", async () => {
			await cybersourcePaymentPlugin(mockServer);

			const registerCall = vi.mocked(mockServer.register).mock.calls[0];
			const options = registerCall[1];

			expect(options).toHaveProperty("sessionHeaderAuthHook", mockPaymentSDK.sessionHeaderAuthHookFn);
			expect(options).toHaveProperty("sessionQueryParamAuthHook", mockPaymentSDK.sessionQueryParamAuthHookFn);
		});
	});

	describe("service initialization", () => {
		it("should initialize service only once per plugin call", async () => {
			await cybersourcePaymentPlugin(mockServer);

			expect(CybersourcePaymentService).toHaveBeenCalledTimes(1);
		});

		it("should pass correct services to CybersourcePaymentService", async () => {
			await cybersourcePaymentPlugin(mockServer);

			expect(CybersourcePaymentService).toHaveBeenCalledWith({
				ctCartService: mockPaymentSDK.ctCartService,
				ctPaymentService: mockPaymentSDK.ctPaymentService,
			});
		});
	});

	describe("plugin function signature", () => {
		it("should be an async function", () => {
			expect(cybersourcePaymentPlugin).toBeInstanceOf(Function);
			expect(cybersourcePaymentPlugin.constructor.name).toBe("AsyncFunction");
		});

		it("should accept FastifyInstance parameter", () => {
			expect(cybersourcePaymentPlugin.length).toBe(1);
		});

		it("should return a Promise", () => {
			const result = cybersourcePaymentPlugin(mockServer);
			expect(result).toBeInstanceOf(Promise);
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

			await cybersourcePaymentPlugin(realishServer);

			expect(realishServer.register).toHaveBeenCalled();
		});

		it("should handle when paymentSDK services are undefined", async () => {
			// Temporarily set services to undefined
			const originalCartService = paymentSDK.ctCartService;
			const originalPaymentService = paymentSDK.ctPaymentService;

			vi.mocked(paymentSDK).ctCartService = undefined as any;
			vi.mocked(paymentSDK).ctPaymentService = undefined as any;

			try {
				await cybersourcePaymentPlugin(mockServer);

				expect(CybersourcePaymentService).toHaveBeenCalledWith({
					ctCartService: undefined,
					ctPaymentService: undefined,
				});
			} finally {
				// Restore original services
				vi.mocked(paymentSDK).ctCartService = originalCartService;
				vi.mocked(paymentSDK).ctPaymentService = originalPaymentService;
			}
		});
	});
});