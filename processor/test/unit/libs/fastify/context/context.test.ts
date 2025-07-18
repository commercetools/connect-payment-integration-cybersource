import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { randomUUID } from "node:crypto";
import * as paymentSdk from "@commercetools/connect-payments-sdk";
import { requestContext } from "@fastify/request-context";
import {
	getRequestContext,
	setRequestContext,
	updateRequestContext,
	getCtSessionIdFromContext,
	getCartIdFromContext,
	getAllowedPaymentMethodsFromContext,
	getPaymentInterfaceFromContext,
	getProcessorUrlFromContext,
	getMerchantReturnUrlFromContext,
	getFutureOrderNumberFromContext,
	requestContextPlugin,
	type ContextData,
} from "../../../../../src/libs/fastify/context/context";

// Mock dependencies
vi.mock("@commercetools/connect-payments-sdk");
vi.mock("@fastify/request-context");
vi.mock("node:crypto");

describe("Context Management", () => {
	let mockPaymentSdk: typeof paymentSdk;
	let mockRequestContext: typeof requestContext;
	let mockRandomUUID: typeof randomUUID;

	beforeEach(() => {
		vi.clearAllMocks();

		// Mock PaymentSDK
		mockPaymentSdk = {
			getCtSessionIdFromContext: vi.fn(),
			getCartIdFromContext: vi.fn(),
			getAllowedPaymentMethodsFromContext: vi.fn(),
			getPaymentInterfaceFromContext: vi.fn(),
			getProcessorUrlFromContext: vi.fn(),
			getMerchantReturnUrlFromContext: vi.fn(),
			getFutureOrderNumberFromContext: vi.fn(),
		} as any;

		// Mock request context
		mockRequestContext = {
			get: vi.fn(),
			set: vi.fn(),
		} as any;

		// Mock randomUUID
		mockRandomUUID = vi.fn().mockReturnValue("test-uuid-123");

		// Set up mocks
		vi.mocked(paymentSdk.getCtSessionIdFromContext).mockImplementation(
			mockPaymentSdk.getCtSessionIdFromContext,
		);
		vi.mocked(paymentSdk.getCartIdFromContext).mockImplementation(
			mockPaymentSdk.getCartIdFromContext,
		);
		vi.mocked(paymentSdk.getAllowedPaymentMethodsFromContext).mockImplementation(
			mockPaymentSdk.getAllowedPaymentMethodsFromContext,
		);
		vi.mocked(paymentSdk.getPaymentInterfaceFromContext).mockImplementation(
			mockPaymentSdk.getPaymentInterfaceFromContext,
		);
		vi.mocked(paymentSdk.getProcessorUrlFromContext).mockImplementation(
			mockPaymentSdk.getProcessorUrlFromContext,
		);
		vi.mocked(paymentSdk.getMerchantReturnUrlFromContext).mockImplementation(
			mockPaymentSdk.getMerchantReturnUrlFromContext,
		);
		vi.mocked(paymentSdk.getFutureOrderNumberFromContext).mockImplementation(
			mockPaymentSdk.getFutureOrderNumberFromContext,
		);
		vi.mocked(requestContext.get).mockImplementation(mockRequestContext.get);
		vi.mocked(requestContext.set).mockImplementation(mockRequestContext.set);
		vi.mocked(randomUUID).mockImplementation(mockRandomUUID);
	});

	afterEach(() => {
		vi.resetAllMocks();
	});

	describe("getRequestContext", () => {
		it("should return context data when available", () => {
			const mockContext = {
				customerId: "customer-123",
				correlationId: "corr-123",
				requestId: "req-123",
			};
			vi.mocked(requestContext.get).mockReturnValue(mockContext);

			const result = getRequestContext();

			expect(requestContext.get).toHaveBeenCalledWith("request");
			expect(result).toEqual(mockContext);
		});

		it("should return empty object when context is not available", () => {
			vi.mocked(requestContext.get).mockReturnValue(null);

			const result = getRequestContext();

			expect(requestContext.get).toHaveBeenCalledWith("request");
			expect(result).toEqual({});
		});

		it("should return empty object when context is undefined", () => {
			vi.mocked(requestContext.get).mockReturnValue(undefined);

			const result = getRequestContext();

			expect(result).toEqual({});
		});
	});

	describe("setRequestContext", () => {
		it("should set context data", () => {
			const contextData: ContextData = {
				customerId: "customer-123",
				correlationId: "corr-123",
				requestId: "req-123",
				path: "/test",
			};

			setRequestContext(contextData);

			expect(requestContext.set).toHaveBeenCalledWith("request", contextData);
		});

		it("should handle minimal context data", () => {
			const contextData: ContextData = {
				correlationId: "corr-123",
				requestId: "req-123",
			};

			setRequestContext(contextData);

			expect(requestContext.set).toHaveBeenCalledWith("request", contextData);
		});
	});

	describe("updateRequestContext", () => {
		it("should merge new context with existing context", () => {
			const existingContext = {
				customerId: "customer-123",
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const newContext = {
				anonymousId: "anon-456",
				path: "/new-path",
			};

			vi.mocked(requestContext.get).mockReturnValue(existingContext);

			updateRequestContext(newContext);

			expect(requestContext.set).toHaveBeenCalledWith("request", {
				...existingContext,
				...newContext,
			});
		});

		it("should handle empty existing context", () => {
			const newContext = {
				customerId: "customer-123",
				correlationId: "corr-123",
				requestId: "req-123",
			};

			vi.mocked(requestContext.get).mockReturnValue({});

			updateRequestContext(newContext);

			expect(requestContext.set).toHaveBeenCalledWith("request", newContext);
		});

		it("should handle null existing context", () => {
			const newContext = {
				customerId: "customer-123",
				correlationId: "corr-123",
				requestId: "req-123",
			};

			vi.mocked(requestContext.get).mockReturnValue(null);

			updateRequestContext(newContext);

			expect(requestContext.set).toHaveBeenCalledWith("request", newContext);
		});

		it("should override existing properties", () => {
			const existingContext = {
				customerId: "old-customer",
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const newContext = {
				customerId: "new-customer",
				anonymousId: "anon-456",
			};

			vi.mocked(requestContext.get).mockReturnValue(existingContext);

			updateRequestContext(newContext);

			expect(requestContext.set).toHaveBeenCalledWith("request", {
				customerId: "new-customer",
				correlationId: "corr-123",
				requestId: "req-123",
				anonymousId: "anon-456",
			});
		});
	});

	describe("getCtSessionIdFromContext", () => {
		it("should get CT session ID from context", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const expectedSessionId = "session-123";

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getCtSessionIdFromContext).mockReturnValue(
				expectedSessionId,
			);

			const result = getCtSessionIdFromContext();

			expect(paymentSdk.getCtSessionIdFromContext).toHaveBeenCalledWith(
				mockContext,
			);
			expect(result).toBe(expectedSessionId);
		});

		it("should handle empty context", () => {
			vi.mocked(requestContext.get).mockReturnValue({});
			vi.mocked(paymentSdk.getCtSessionIdFromContext).mockReturnValue(undefined);

			const result = getCtSessionIdFromContext();

			expect(paymentSdk.getCtSessionIdFromContext).toHaveBeenCalledWith({});
			expect(result).toBeUndefined();
		});
	});

	describe("getCartIdFromContext", () => {
		it("should get cart ID from context", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const expectedCartId = "cart-123";

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getCartIdFromContext).mockReturnValue(expectedCartId);

			const result = getCartIdFromContext();

			expect(paymentSdk.getCartIdFromContext).toHaveBeenCalledWith(mockContext);
			expect(result).toBe(expectedCartId);
		});
	});

	describe("getAllowedPaymentMethodsFromContext", () => {
		it("should get allowed payment methods from context", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const expectedMethods = ["card", "paypal", "apple_pay"];

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getAllowedPaymentMethodsFromContext).mockReturnValue(
				expectedMethods,
			);

			const result = getAllowedPaymentMethodsFromContext();

			expect(paymentSdk.getAllowedPaymentMethodsFromContext).toHaveBeenCalledWith(
				mockContext,
			);
			expect(result).toEqual(expectedMethods);
		});

		it("should handle empty payment methods", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getAllowedPaymentMethodsFromContext).mockReturnValue(
				[],
			);

			const result = getAllowedPaymentMethodsFromContext();

			expect(result).toEqual([]);
		});
	});

	describe("getPaymentInterfaceFromContext", () => {
		it("should get payment interface from context", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const expectedInterface = "cybersource";

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getPaymentInterfaceFromContext).mockReturnValue(
				expectedInterface,
			);

			const result = getPaymentInterfaceFromContext();

			expect(paymentSdk.getPaymentInterfaceFromContext).toHaveBeenCalledWith(
				mockContext,
			);
			expect(result).toBe(expectedInterface);
		});

		it("should handle undefined payment interface", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getPaymentInterfaceFromContext).mockReturnValue(
				undefined,
			);

			const result = getPaymentInterfaceFromContext();

			expect(result).toBeUndefined();
		});
	});

	describe("getProcessorUrlFromContext", () => {
		it("should get processor URL from context", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const expectedUrl = "https://processor.example.com";

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getProcessorUrlFromContext).mockReturnValue(
				expectedUrl,
			);

			const result = getProcessorUrlFromContext();

			expect(paymentSdk.getProcessorUrlFromContext).toHaveBeenCalledWith(
				mockContext,
			);
			expect(result).toBe(expectedUrl);
		});
	});

	describe("getMerchantReturnUrlFromContext", () => {
		it("should get merchant return URL from context", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const expectedUrl = "https://merchant.example.com/return";

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getMerchantReturnUrlFromContext).mockReturnValue(
				expectedUrl,
			);

			const result = getMerchantReturnUrlFromContext();

			expect(paymentSdk.getMerchantReturnUrlFromContext).toHaveBeenCalledWith(
				mockContext,
			);
			expect(result).toBe(expectedUrl);
		});

		it("should handle undefined merchant return URL", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getMerchantReturnUrlFromContext).mockReturnValue(
				undefined,
			);

			const result = getMerchantReturnUrlFromContext();

			expect(result).toBeUndefined();
		});
	});

	describe("getFutureOrderNumberFromContext", () => {
		it("should get future order number from context", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};
			const expectedOrderNumber = "ORD-123456";

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getFutureOrderNumberFromContext).mockReturnValue(
				expectedOrderNumber,
			);

			const result = getFutureOrderNumberFromContext();

			expect(paymentSdk.getFutureOrderNumberFromContext).toHaveBeenCalledWith(
				mockContext,
			);
			expect(result).toBe(expectedOrderNumber);
		});

		it("should handle undefined future order number", () => {
			const mockContext = {
				correlationId: "corr-123",
				requestId: "req-123",
			};

			vi.mocked(requestContext.get).mockReturnValue(mockContext);
			vi.mocked(paymentSdk.getFutureOrderNumberFromContext).mockReturnValue(
				undefined,
			);

			const result = getFutureOrderNumberFromContext();

			expect(result).toBeUndefined();
		});
	});

	describe("requestContextPlugin", () => {
		let mockFastify: FastifyInstance;
		let mockRequest: FastifyRequest;
		let mockReply: FastifyReply;
		let mockDone: () => void;

		beforeEach(() => {
			mockDone = vi.fn();
			mockRequest = {
				headers: {},
				url: "/test-path",
				routeOptions: { url: "/test/:id" },
				params: { id: "123" },
				query: { filter: "active" },
				id: "request-id-123",
			} as any;
			mockReply = {} as FastifyReply;

			mockFastify = {
				decorateRequest: vi.fn(),
				addHook: vi.fn(),
				register: vi.fn().mockResolvedValue(undefined),
			} as unknown as FastifyInstance;
		});

		it("should register the plugin successfully", async () => {
			await requestContextPlugin(mockFastify);

			expect(mockFastify.decorateRequest).toHaveBeenCalledWith(
				"correlationId",
				"",
			);
			expect(mockFastify.addHook).toHaveBeenCalledWith(
				"onRequest",
				expect.any(Function),
			);
			expect(mockFastify.register).toHaveBeenCalled();
		});

		it("should set correlationId from header in onRequest hook", async () => {
			await requestContextPlugin(mockFastify);

			const onRequestHook = vi.mocked(mockFastify.addHook).mock.calls[0][1];
			mockRequest.headers["x-correlation-id"] = "header-correlation-123";

			onRequestHook(mockRequest, mockReply, mockDone);

			expect(mockRequest.correlationId).toBe("header-correlation-123");
			expect(mockDone).toHaveBeenCalled();
		});

		it("should handle missing correlationId header in onRequest hook", async () => {
			await requestContextPlugin(mockFastify);

			const onRequestHook = vi.mocked(mockFastify.addHook).mock.calls[0][1];

			onRequestHook(mockRequest, mockReply, mockDone);

			expect(mockRequest.correlationId).toBeUndefined();
			expect(mockDone).toHaveBeenCalled();
		});

		it("should configure fastifyRequestContext with correct defaults", async () => {
			await requestContextPlugin(mockFastify);

			const registerCall = vi.mocked(mockFastify.register).mock.calls[0];
			const [, options] = registerCall;

			expect(options.hook).toBe("onRequest");
			expect(options.defaultStoreValues).toBeInstanceOf(Function);

			// Test defaultStoreValues function
			mockRequest.correlationId = "test-correlation";
			const defaultValues = options.defaultStoreValues(mockRequest);

			expect(defaultValues).toEqual({
				request: {
					path: "/test-path",
					pathTemplate: "/test/:id",
					pathParams: { id: "123" },
					query: { filter: "active" },
					correlationId: "test-correlation",
					requestId: "request-id-123",
				},
			});
		});

		it("should generate UUID when correlationId is not present", async () => {
			await requestContextPlugin(mockFastify);

			const registerCall = vi.mocked(mockFastify.register).mock.calls[0];
			const [, options] = registerCall;

			// Test defaultStoreValues function without correlationId
			mockRequest.correlationId = undefined;
			const defaultValues = options.defaultStoreValues(mockRequest);

			expect(randomUUID).toHaveBeenCalled();
			expect(defaultValues.request.correlationId).toBe("test-uuid-123");
		});

		it("should handle array correlationId header", async () => {
			await requestContextPlugin(mockFastify);

			const onRequestHook = vi.mocked(mockFastify.addHook).mock.calls[0][1];
			mockRequest.headers["x-correlation-id"] = ["first-id", "second-id"];

			onRequestHook(mockRequest, mockReply, mockDone);

			// The type cast to string will keep the array as-is due to how the mock works
			expect(mockRequest.correlationId).toEqual(["first-id", "second-id"]);
		});
	});

	describe("ContextData type", () => {
		it("should support all optional fields", () => {
			const contextData: ContextData = {
				correlationId: "corr-123",
				requestId: "req-123",
			};

			expect(contextData.correlationId).toBe("corr-123");
			expect(contextData.requestId).toBe("req-123");
			expect(contextData.anonymousId).toBeUndefined();
			expect(contextData.customerId).toBeUndefined();
		});

		it("should support all fields when provided", () => {
			const mockAuth = {
				type: "bearer",
				token: "token-123",
			} as any;

			const contextData: ContextData = {
				anonymousId: "anon-123",
				customerId: "customer-123",
				path: "/test-path",
				pathTemplate: "/test/:id",
				pathParams: { id: "123" },
				query: { filter: "active" },
				correlationId: "corr-123",
				requestId: "req-123",
				authentication: mockAuth,
			};

			expect(contextData.anonymousId).toBe("anon-123");
			expect(contextData.customerId).toBe("customer-123");
			expect(contextData.path).toBe("/test-path");
			expect(contextData.pathTemplate).toBe("/test/:id");
			expect(contextData.pathParams).toEqual({ id: "123" });
			expect(contextData.query).toEqual({ filter: "active" });
			expect(contextData.correlationId).toBe("corr-123");
			expect(contextData.requestId).toBe("req-123");
			expect(contextData.authentication).toBe(mockAuth);
		});
	});
});