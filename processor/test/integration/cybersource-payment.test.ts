import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setupFastify } from "../../src/server/server";
import { cybersourcePaymentRoutes } from "../../src/routes/cybersource-payment.route";

describe("CyberSource Payment Routes Integration Tests", () => {
	let app: FastifyInstance;
	let appWithAuth: FastifyInstance;

	const mockPaymentService = {
		confirmPayment: vi.fn(),
		actionGetUnifiedCheckoutCaptureContext: vi.fn(),
		actionGetCheckoutCaptureContext: vi.fn(),
		createCommercetoolsPayment: vi.fn(),
	};

	const mockSessionQueryParamAuthHook = {
		authenticate: () => async (request: any, _reply: any) => {
			request.sessionData = {
				sessionId: request.query.sessionId || "test-session-id",
				valid: true,
			};
		},
	};

	const mockSessionHeaderAuthHook = {
		authenticate: () => async (request: any, _reply: any) => {
			request.sessionData = {
				sessionId: request.headers["x-session-id"] || "test-session-id",
				valid: true,
			};
		},
	};

	beforeEach(async () => {
		vi.clearAllMocks();
		
		// Create app without authentication for testing unauthenticated endpoints
		app = await setupFastify();
		
		await app.register(cybersourcePaymentRoutes, {
			prefix: "/cybersource",
			paymentService: mockPaymentService,
			sessionQueryParamAuthHook: {
				authenticate: () => async (_request: any, reply: any) => {
					reply.code(401).send({ error: "Unauthorized" });
				},
			},
			sessionHeaderAuthHook: {
				authenticate: () => async (_request: any, reply: any) => {
					reply.code(401).send({ error: "Unauthorized" });
				},
			},
		});

		await app.ready();

		// Create app with mocked authentication for testing authenticated endpoints
		appWithAuth = await setupFastify();
		
		await appWithAuth.register(cybersourcePaymentRoutes, {
			prefix: "/cybersource",
			paymentService: mockPaymentService,
			sessionQueryParamAuthHook: mockSessionQueryParamAuthHook,
			sessionHeaderAuthHook: mockSessionHeaderAuthHook,
		});

		await appWithAuth.ready();
	});

	afterEach(async () => {
		await app.close();
		await appWithAuth.close();
	});

	describe("GET /payments/details", () => {
		it("should return 401 for unauthenticated request", async () => {
			const response = await app.inject({
				method: "GET",
				url: "/cybersource/payments/details?paymentReference=test-ref",
			});

			expect(response.statusCode).toBe(401);
			const responseJson = await response.json();
			expect(responseJson.error).toBe("Unauthorized");
		});

		it("should return 500 for missing paymentReference", async () => {
			const response = await appWithAuth.inject({
				method: "GET",
				url: "/cybersource/payments/details?sessionId=test-session",
			});

			expect(response.statusCode).toBe(500);
		});

		it("should confirm payment with valid paymentReference", async () => {
			mockPaymentService.confirmPayment.mockResolvedValue({
				redirectUrl: "https://example.com/success",
			});

			const response = await appWithAuth.inject({
				method: "GET",
				url: "/cybersource/payments/details?paymentReference=test-ref&sessionId=test-session",
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.redirectUrl).toBe("https://example.com/success");
			expect(mockPaymentService.confirmPayment).toHaveBeenCalledWith({
				paymentReference: "test-ref",
			});
		});

		it("should handle payment service errors", async () => {
			mockPaymentService.confirmPayment.mockRejectedValue(
				new Error("Payment service error"),
			);

			const response = await appWithAuth.inject({
				method: "GET",
				url: "/cybersource/payments/details?paymentReference=test-ref&sessionId=test-session",
			});

			expect(response.statusCode).toBe(500);
		});
	});

	describe("POST /webhooks/cybersource", () => {
		it("should accept webhook notification and return received: true", async () => {
			const webhookPayload = {
				eventType: "payment.completed",
				merchantReferenceCode: "test-ref-123",
				requestID: "webhook-request-id",
			};

			const response = await app.inject({
				method: "POST",
				url: "/cybersource/webhooks/cybersource",
				payload: webhookPayload,
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.received).toBe(true);
		});

		it("should handle malformed webhook payload gracefully", async () => {
			const response = await app.inject({
				method: "POST",
				url: "/cybersource/webhooks/cybersource",
				payload: "invalid-json",
				headers: { "content-type": "text/plain" },
			});

			expect(response.statusCode).toBe(400);
		});

		it("should handle empty webhook payload", async () => {
			const response = await app.inject({
				method: "POST",
				url: "/cybersource/webhooks/cybersource",
				payload: {},
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.received).toBe(true);
		});
	});

	describe("GET /webhooks/notifications", () => {
		it("should return health check response", async () => {
			const response = await app.inject({
				method: "GET",
				url: "/cybersource/webhooks/notifications",
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.received).toBe(true);
			expect(responseJson.timestamp).toBeTypeOf("number");
			expect(responseJson.dateTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
		});

		it("should handle healthCheck query parameter", async () => {
			const response = await app.inject({
				method: "GET",
				url: "/cybersource/webhooks/notifications?healthCheck=true",
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.received).toBe(true);
		});
	});

	describe("POST /webhooks/notifications", () => {
		it("should accept notification payload", async () => {
			const notificationPayload = {
				eventType: "notification.test",
				data: { test: "data" },
			};

			const response = await app.inject({
				method: "POST",
				url: "/cybersource/webhooks/notifications",
				payload: notificationPayload,
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.received).toBe(true);
			expect(responseJson.timestamp).toBeTypeOf("number");
			expect(responseJson.dateTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
		});
	});

	describe("POST /webhooks/process", () => {
		it("should process transaction status webhook", async () => {
			const processPayload = {
				transactionId: "txn-123",
				status: "COMPLETED",
				amount: 10000,
			};

			const response = await app.inject({
				method: "POST",
				url: "/cybersource/webhooks/process",
				payload: processPayload,
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.received).toBe(true);
			expect(responseJson.timestamp).toBeTypeOf("number");
			expect(responseJson.dateTime).toMatch(/^\d{4}-\d{2}-\d{2}T/);
		});

		it("should handle empty process payload", async () => {
			const response = await app.inject({
				method: "POST",
				url: "/cybersource/webhooks/process",
				payload: {},
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.received).toBe(true);
		});
	});

	describe("POST /uc_capture_context", () => {
		it("should return 401 for unauthenticated request", async () => {
			const response = await app.inject({
				method: "POST",
				url: "/cybersource/uc_capture_context",
				payload: {
					totalAmount: 10000,
					currency: "USD",
					country: "US",
				},
			});

			expect(response.statusCode).toBe(401);
		});

		it("should return capture context for valid request", async () => {
			const mockCaptureContext = "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9...";
			mockPaymentService.actionGetUnifiedCheckoutCaptureContext.mockResolvedValue(
				mockCaptureContext,
			);

			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/uc_capture_context",
				payload: {
					totalAmount: 10000,
					currency: "USD",
					country: "US",
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.captureContext).toBe(mockCaptureContext);
			expect(
				mockPaymentService.actionGetUnifiedCheckoutCaptureContext,
			).toHaveBeenCalledWith({
				totalAmount: 10000,
				currency: "USD",
				country: "US",
			});
		});

		it("should return 400 for invalid payload", async () => {
			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/uc_capture_context",
				payload: {
					totalAmount: "invalid",
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(400);
		});

		it("should handle service errors", async () => {
			mockPaymentService.actionGetUnifiedCheckoutCaptureContext.mockRejectedValue(
				new Error("Service error"),
			);

			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/uc_capture_context",
				payload: {
					totalAmount: 10000,
					currency: "USD",
					country: "US",
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(500);
		});
	});

	describe("POST /capture_context", () => {
		it("should return 401 for unauthenticated request", async () => {
			const response = await app.inject({
				method: "POST",
				url: "/cybersource/capture_context",
				payload: {
					totalAmount: 10000,
					currency: "USD",
					country: "US",
				},
			});

			expect(response.statusCode).toBe(401);
		});

		it("should return capture context for valid request", async () => {
			const mockCaptureContext = "eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9...";
			mockPaymentService.actionGetCheckoutCaptureContext.mockResolvedValue(
				mockCaptureContext,
			);

			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/capture_context",
				payload: {
					totalAmount: 10000,
					currency: "USD",
					country: "US",
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.captureContext).toBe(mockCaptureContext);
			expect(
				mockPaymentService.actionGetCheckoutCaptureContext,
			).toHaveBeenCalledWith({
				totalAmount: 10000,
				currency: "USD",
				country: "US",
			});
		});
	});

	describe("POST /process", () => {
		it("should return 401 for unauthenticated request", async () => {
			const response = await app.inject({
				method: "POST",
				url: "/cybersource/process",
				payload: {
					transientToken: "test-token",
					captureContentToken: "test-capture-token",
				},
			});

			expect(response.statusCode).toBe(401);
		});

		it("should process payment with transient token", async () => {
			const mockPayment = {
				id: "payment-123",
				version: 1,
				amountPlanned: {
					type: "centPrecision",
					currencyCode: "USD",
					centAmount: 10000,
					fractionDigits: 2,
				},
			};

			mockPaymentService.createCommercetoolsPayment.mockResolvedValue(
				mockPayment,
			);

			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/process",
				payload: {
					transientToken: "test-transient-token",
					captureContentToken: "test-capture-token",
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.payment).toEqual(mockPayment);
			expect(mockPaymentService.createCommercetoolsPayment).toHaveBeenCalledWith(
				"test-transient-token",
			);
		});

		it("should return 400 for invalid payload", async () => {
			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/process",
				payload: {},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(400);
		});
	});

	describe("POST /authorize", () => {
		it("should return 401 for unauthenticated request", async () => {
			const response = await app.inject({
				method: "POST",
				url: "/cybersource/authorize",
				payload: {
					transientToken: "test-token",
					captureContentToken: "test-token",
				},
			});

			expect(response.statusCode).toBe(401);
		});

		it("should authorize payment with capture content token", async () => {
			const mockPayment = {
				id: "payment-123",
				version: 1,
				amountPlanned: {
					type: "centPrecision",
					currencyCode: "USD",
					centAmount: 10000,
					fractionDigits: 2,
				},
			};

			mockPaymentService.createCommercetoolsPayment.mockResolvedValue(
				mockPayment,
			);

			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/authorize",
				payload: {
					transientToken: "test-transient-token",
					captureContentToken: "test-capture-token",
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.payment).toEqual(mockPayment);
			expect(mockPaymentService.createCommercetoolsPayment).toHaveBeenCalledWith(
				"test-capture-token",
				undefined,
				undefined,
			);
		});

		it("should authorize payment with billing and shipping info", async () => {
			const mockPayment = {
				id: "payment-123",
				version: 1,
			};

			const billTo = {
				firstName: "John",
				lastName: "Doe",
				email: "john.doe@example.com",
			};

			const shipTo = {
				firstName: "Jane",
				lastName: "Smith",
				address1: "123 Main St",
			};

			mockPaymentService.createCommercetoolsPayment.mockResolvedValue(
				mockPayment,
			);

			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/authorize",
				payload: {
					transientToken: "test-transient-token",
					captureContentToken: "test-capture-token",
					billTo,
					shipTo,
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(200);
			const responseJson = await response.json();
			expect(responseJson.payment).toEqual(mockPayment);
			expect(mockPaymentService.createCommercetoolsPayment).toHaveBeenCalledWith(
				"test-capture-token",
				billTo,
				shipTo,
			);
		});

		it("should handle payment service errors", async () => {
			mockPaymentService.createCommercetoolsPayment.mockRejectedValue(
				new Error("Payment processing failed"),
			);

			const response = await appWithAuth.inject({
				method: "POST",
				url: "/cybersource/authorize",
				payload: {
					transientToken: "test-transient-token",
					captureContentToken: "test-capture-token",
				},
				headers: {
					"x-session-id": "test-session",
				},
			});

			expect(response.statusCode).toBe(500);
		});
	});
});