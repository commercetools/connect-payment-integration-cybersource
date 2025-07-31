import {
  describe,
  it,
  expect,
  beforeEach,
  vi,
  type MockedFunction,
} from "vitest";
import type {
  CommercetoolsCartService,
  CommercetoolsPaymentService,
  Cart,
  Payment,
} from "@commercetools/connect-payments-sdk";
import CybersourcePaymentService from "../../../src/services/cybersource-payment.service";
import { CybersourceClient } from "../../../src/config/cybersource.client";
import * as configModule from "../../../src/config/config";
import * as contextModule from "../../../src/libs/fastify/context/context";
import { appLogger, paymentSDK } from "../../../src/payment-sdk";

// Mock the modules
vi.mock("../../../src/config/config");
vi.mock("../../../src/config/cybersource.client");
vi.mock("../../../src/libs/fastify/context/context");
vi.mock("../../../src/payment-sdk", () => ({
  appLogger: {
    info: vi.fn(),
    error: vi.fn(),
  },
  paymentSDK: {
    ctAuthorizationService: {},
  },
}));

describe("CybersourcePaymentService", () => {
  let service: CybersourcePaymentService;
  let mockCtCartService: CommercetoolsCartService;
  let mockCtPaymentService: CommercetoolsPaymentService;
  let mockCybersourceClient: CybersourceClient;
  let mockGetConfig: MockedFunction<typeof configModule.getConfig>;

  const mockConfig = {
    cybersourceMerchantId: "test-merchant-id",
    cybersourceSecretKey: "test-secret-key",
    cybersourceKeyId: "test-key-id",
    cyberSourceEnvironment: "test",
    cybersourceTargetOrigin: "example.com",
    allowedCardNetworks: "VISA,MASTERCARD",
    allowedPaymentTypes: "PANENTRY,GOOGLEPAY",
    healthCheckTimeout: 5000,
    projectKey: "test-project",
  };

  const mockCart: Cart = {
    id: "cart-123",
    version: 1,
    customerId: "customer-123",
    createdAt: "2024-01-01T00:00:00Z",
    lastModifiedAt: "2024-01-01T00:00:00Z",
    lineItems: [],
    cartState: "Active",
    totalPrice: {
      type: "centPrecision",
      currencyCode: "USD",
      centAmount: 10000,
      fractionDigits: 2,
    },
    billingAddress: {
      firstName: "John",
      lastName: "Doe",
      streetName: "123 Main St",
      city: "Anytown",
      state: "CA",
      postalCode: "12345",
      country: "US",
      email: "john.doe@example.com",
      phone: "+1234567890",
    },
    shippingAddress: {
      firstName: "Jane",
      lastName: "Smith",
      streetName: "456 Oak Ave",
      city: "Another City",
      state: "NY",
      postalCode: "67890",
      country: "US",
    },
  };

  const mockPayment: Payment = {
    id: "payment-123",
    version: 1,
    amountPlanned: {
      type: "centPrecision",
      currencyCode: "USD",
      centAmount: 10000,
      fractionDigits: 2,
    },
    transactions: [
      {
        id: "txn-auth-123",
        type: "Authorization",
        amount: {
          type: "centPrecision",
          currencyCode: "USD",
          centAmount: 10000,
          fractionDigits: 2,
        },
        state: "Success",
        interactionId: "cs-auth-123",
        timestamp: "2024-01-01T00:00:00Z",
      },
    ],
    interfaceInteractions: [],
    paymentStatus: {},
    createdAt: "2024-01-01T00:00:00Z",
    lastModifiedAt: "2024-01-01T00:00:00Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock the config
    mockGetConfig = vi.mocked(configModule.getConfig);
    mockGetConfig.mockReturnValue(mockConfig);

    // Mock the services
    mockCtCartService = {
      getCart: vi.fn(),
      getPaymentAmount: vi.fn(),
      getPlannedPaymentAmount: vi.fn(),
      addPayment: vi.fn(),
    } as unknown as CommercetoolsCartService;

    mockCtPaymentService = {
      getPayment: vi.fn(),
      createPayment: vi.fn(),
      updatePayment: vi.fn(),
    } as unknown as CommercetoolsPaymentService;

    // Mock the Cybersource client
    mockCybersourceClient = {
      post: vi.fn(),
    } as unknown as CybersourceClient;

    // Mock the context functions
    vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("cart-123");
    vi.mocked(contextModule.getPaymentInterfaceFromContext).mockReturnValue(
      "cybersource",
    );

    // Create service instance
    service = new CybersourcePaymentService({
      ctCartService: mockCtCartService,
      ctPaymentService: mockCtPaymentService,
      cybersourceClient: mockCybersourceClient,
    });
  });

  describe("constructor", () => {
    it("should create service with provided cybersource client", () => {
      const service = new CybersourcePaymentService({
        ctCartService: mockCtCartService,
        ctPaymentService: mockCtPaymentService,
        cybersourceClient: mockCybersourceClient,
      });

      expect(service).toBeInstanceOf(CybersourcePaymentService);
    });

    it("should create service with default cybersource client when not provided", () => {
      const service = new CybersourcePaymentService({
        ctCartService: mockCtCartService,
        ctPaymentService: mockCtPaymentService,
      });

      expect(service).toBeInstanceOf(CybersourcePaymentService);
    });
  });

  describe("config", () => {
    it("should return configuration response", async () => {
      const result = await service.config();

      expect(result).toEqual({
        clientKey: "test-secret-key",
        environment: "test",
      });
    });
  });


  describe("actionGetUnifiedCheckoutCaptureContext", () => {
    it("should return capture context for unified checkout", async () => {
      const mockCart = {
        id: "mock-cart-id",
        version: 1,
        billingAddress: {
          country: "US",
        },
      };

      const mockResponse = {
        statusCode: 200,
        headers: {},
        data: "mock-capture-context-token",
      };

      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("mock-cart-id");
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart as Cart);
      vi.mocked(mockCtCartService.getPlannedPaymentAmount).mockResolvedValue({
        currencyCode: "USD",
        centAmount: 1000000,
      });
      vi.mocked(mockCybersourceClient.post).mockResolvedValue(mockResponse);

      const request = {
        totalAmount: 10000,
        currency: "USD",
        country: "US",
      };

      const result =
        await service.actionGetUnifiedCheckoutCaptureContext(request);

      expect(result).toBe("mock-capture-context-token");
      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/up/v1/capture-contexts",
        expect.objectContaining({
          clientVersion: "0.26",
          targetOrigins: ["https://example.com"],
          allowedCardNetworks: ["VISA", "MASTERCARD"],
          country: "US",
          locale: "en_US",
          orderInformation: expect.objectContaining({
            amountDetails: {
              totalAmount: 10000,
              currency: "USD",
            },
          }),
        }),
      );
      expect(appLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: 200,
          data: "mock-capture-context-token",
        }),
        "Capture Context Response",
      );
    });

    it("should use default country if not provided", async () => {
      const mockCart = {
        id: "mock-cart-id",
        version: 1,
      };

      const mockResponse = {
        statusCode: 200,
        headers: {},
        data: "mock-capture-context-token",
      };

      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("mock-cart-id");
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart as Cart);
      vi.mocked(mockCtCartService.getPlannedPaymentAmount).mockResolvedValue({
        currencyCode: "USD",
        centAmount: 1000000,
      });
      vi.mocked(mockCybersourceClient.post).mockResolvedValue(mockResponse);

      const request = {
        totalAmount: 10000,
        currency: "USD",
      };

      await service.actionGetUnifiedCheckoutCaptureContext(request);

      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/up/v1/capture-contexts",
        expect.objectContaining({
          country: "US",
        }),
      );
    });

    it("should include billTo if provided", async () => {
      const mockCart = {
        id: "mock-cart-id",
        version: 1,
      };

      const mockResponse = {
        statusCode: 200,
        headers: {},
        data: "mock-capture-context-token",
      };

      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("mock-cart-id");
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart as Cart);
      vi.mocked(mockCtCartService.getPlannedPaymentAmount).mockResolvedValue({
        currencyCode: "USD",
        centAmount: 1000000,
      });
      vi.mocked(mockCybersourceClient.post).mockResolvedValue(mockResponse);

      const request = {
        totalAmount: 10000,
        currency: "USD",
        billTo: {
          firstName: "John",
          lastName: "Doe",
          email: "john@example.com",
        },
      };

      await service.actionGetUnifiedCheckoutCaptureContext(request);

      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/up/v1/capture-contexts",
        expect.objectContaining({
          orderInformation: expect.objectContaining({
            billTo: request.billTo,
          }),
        }),
      );
    });

    it("should handle errors and log them", async () => {
      const mockCart = {
        id: "mock-cart-id",
        version: 1,
      };

      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("mock-cart-id");
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart as Cart);
      vi.mocked(mockCtCartService.getPlannedPaymentAmount).mockResolvedValue({
        currencyCode: "USD",
        centAmount: 1000000,
      });
      
      const mockError = new Error("API Error");
      vi.mocked(mockCybersourceClient.post).mockRejectedValue(mockError);

      const request = {
        totalAmount: 10000,
        currency: "USD",
      };

      await expect(
        service.actionGetUnifiedCheckoutCaptureContext(request),
      ).rejects.toThrow("API Error");

      expect(appLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "API Error",
          error: mockError,
        }),
        "Capture Context Error",
      );
    });

    it("should fetch cart data when no amount provided", async () => {
      const mockCart = {
        id: "mock-cart-id",
        version: 1,
        billingAddress: {
          country: "DE",
          firstName: "Max",
          lastName: "Mustermann",
          streetName: "Hauptstraße 1",
          city: "Berlin",
          state: "Berlin",
          postalCode: "10115",
          email: "max@example.de",
          phone: "+491234567890",
        },
      };

      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("mock-cart-id");
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart as Cart);
      vi.mocked(mockCtCartService.getPlannedPaymentAmount).mockResolvedValue({
        currencyCode: "EUR",
        centAmount: 25000,
      });

      const mockResponse = {
        statusCode: 200,
        headers: {},
        data: "mock-capture-context-token",
      };
      vi.mocked(mockCybersourceClient.post).mockResolvedValue(mockResponse);

      // Call without amounts
      const request = {};
      const result = await service.actionGetUnifiedCheckoutCaptureContext(request);

      expect(result).toBe("mock-capture-context-token");
      expect(mockCtCartService.getCart).toHaveBeenCalledWith({ id: "mock-cart-id" });
      expect(mockCtCartService.getPlannedPaymentAmount).toHaveBeenCalledWith({ cart: mockCart });
      
      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/up/v1/capture-contexts",
        expect.objectContaining({
          country: "DE",
          orderInformation: expect.objectContaining({
            amountDetails: {
              totalAmount: 250,
              currency: "EUR",
            },
            billTo: {
              firstName: "Max",
              lastName: "Mustermann",
              address1: "Hauptstraße 1",
              locality: "Berlin",
              administrativeArea: "Berlin",
              postalCode: "10115",
              country: "DE",
              email: "max@example.de",
              phoneNumber: "+491234567890",
            },
          }),
        }),
      );
    });
  });

  describe("actionGetCheckoutCaptureContext", () => {
    it("should return capture context for checkout", async () => {
      const mockCart = {
        id: "mock-cart-id",
        version: 1,
        country: "US",
      };

      const mockResponse = {
        statusCode: 200,
        headers: {},
        data: "mock-capture-context-token",
      };

      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("mock-cart-id");
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart as Cart);
      vi.mocked(mockCtCartService.getPlannedPaymentAmount).mockResolvedValue({
        currencyCode: "USD",
        centAmount: 1000000,
      });
      vi.mocked(mockCybersourceClient.post).mockResolvedValue(mockResponse);

      const request = {
        totalAmount: 10000,
        currency: "USD",
        country: "US",
      };

      const result = await service.actionGetCheckoutCaptureContext(request);

      expect(result).toBe("mock-capture-context-token");
      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/microform/v2/sessions",
        expect.objectContaining({
          clientVersion: "v2",
          allowedPaymentTypes: ["CARD"],
        }),
      );
    });

    it("should fetch cart data when no amounts provided", async () => {
      const mockCart = {
        id: "mock-cart-id",
        version: 1,
        shippingAddress: {
          country: "GB",
        },
      };

      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue("mock-cart-id");
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart as Cart);
      vi.mocked(mockCtCartService.getPlannedPaymentAmount).mockResolvedValue({
        currencyCode: "GBP",
        centAmount: 15000,
      });

      const mockResponse = {
        statusCode: 200,
        headers: {},
        data: "mock-capture-context-token",
      };
      vi.mocked(mockCybersourceClient.post).mockResolvedValue(mockResponse);

      // Call without amounts
      const request = {};
      const result = await service.actionGetCheckoutCaptureContext(request);

      expect(result).toBe("mock-capture-context-token");
      expect(mockCtCartService.getPlannedPaymentAmount).toHaveBeenCalledWith({ cart: mockCart });
      
      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/microform/v2/sessions",
        expect.objectContaining({
          country: "GB",
          orderInformation: expect.objectContaining({
            amountDetails: {
              totalAmount: 150,
              currency: "GBP",
            },
          }),
        }),
      );
    });
  });

  describe("verifyCybersourceToken", () => {
    it("should verify and decode transient token", () => {
      const mockPayload = { iss: "cybersource", exp: 1234567890 };
      const mockToken = `header.${btoa(JSON.stringify(mockPayload))}.signature`;

      const result = service.verifyCybersourceToken(mockToken);

      expect(result).toEqual(mockPayload);
    });

    it("should throw error for missing token", () => {
      expect(() => service.verifyCybersourceToken("")).toThrow(
        "Transient token is required",
      );
    });
  });

  describe("createCommercetoolsPayment", () => {
    beforeEach(() => {
      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart);
      vi.mocked(mockCtCartService.getPaymentAmount).mockResolvedValue({
        type: "centPrecision",
        currencyCode: "USD",
        centAmount: 10000,
        fractionDigits: 2,
      });
      vi.mocked(mockCtPaymentService.createPayment).mockResolvedValue(
        mockPayment,
      );
      vi.mocked(mockCtCartService.addPayment).mockResolvedValue();
    });

    it("should create commercetools payment successfully", async () => {
      const mockPayload = { iss: "cybersource", exp: 1234567890 };
      const mockToken = `header.${btoa(JSON.stringify(mockPayload))}.signature`;

      const mockAuthResponse = {
        id: "cs-auth-123",
        status: "AUTHORIZED",
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue({
        data: mockAuthResponse,
      });

      const result = await service.createCommercetoolsPayment(mockToken);

      expect(result).toEqual(mockPayment);
      expect(mockCtCartService.getCart).toHaveBeenCalledWith({
        id: "cart-123",
      });
      expect(mockCtPaymentService.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          amountPlanned: expect.objectContaining({
            currencyCode: "USD",
            centAmount: 10000,
          }),
          transactions: expect.arrayContaining([
            expect.objectContaining({
              type: "Authorization",
              interactionId: "cs-auth-123",
            }),
          ]),
        }),
      );
    });

    it("should throw error when cart ID is missing", async () => {
      vi.mocked(contextModule.getCartIdFromContext).mockReturnValue(null);

      const mockPayload = { iss: "cybersource", exp: 1234567890 };
      const mockToken = `header.${btoa(JSON.stringify(mockPayload))}.signature`;

      await expect(
        service.createCommercetoolsPayment(mockToken),
      ).rejects.toThrow("Session not active or missing cart ID");
    });

    it("should include billing and shipping overrides", async () => {
      const mockPayload = { iss: "cybersource", exp: 1234567890 };
      const mockToken = `header.${btoa(JSON.stringify(mockPayload))}.signature`;

      const mockAuthResponse = {
        id: "cs-auth-123",
        status: "AUTHORIZED",
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue({
        data: mockAuthResponse,
      });

      const billTo = {
        firstName: "Override",
        lastName: "User",
        email: "override@example.com",
      };

      const shipTo = {
        firstName: "Ship",
        lastName: "To",
        address1: "Ship Address",
      };

      await service.createCommercetoolsPayment(mockToken, billTo, shipTo);

      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/pts/v2/payments",
        expect.objectContaining({
          orderInformation: expect.objectContaining({
            billTo,
            shipTo,
          }),
        }),
      );
    });
  });

  describe("capturePayment", () => {
    it("should capture payment successfully", async () => {
      const mockCaptureResponse = {
        id: "cs-capture-123",
        status: "AUTHORIZED",
        processingInformation: {
          reasonCode: "100",
        },
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue({
        data: mockCaptureResponse,
      });

      vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();

      const request = {
        payment: mockPayment,
        amount: {
          currencyCode: "USD",
          centAmount: 5000,
        },
        merchantReference: "merchant-ref-123",
      };

      const result = await service.capturePayment(request);

      expect(result).toEqual({
        outcome: "approved",
        pspReference: "cs-capture-123",
      });

      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/pts/v2/payments/cs-auth-123/captures",
        expect.objectContaining({
          clientReferenceInformation: {
            code: "payment-123",
          },
          orderInformation: {
            amountDetails: {
              totalAmount: "50.00",
              currency: "USD",
            },
          },
        }),
      );

      expect(mockCtPaymentService.updatePayment).toHaveBeenCalledWith({
        id: "payment-123",
        pspReference: "cs-capture-123",
        transaction: expect.objectContaining({
          type: "Charge",
          state: "Initial",
          interactionId: "cs-auth-123",
          amount: {
            currencyCode: "USD",
            centAmount: 5000,
          },
        }),
      });
    });

    it("should handle transaction already settled error", async () => {
      const cybersourceError = {
        name: "CybersourceError",
        details: {
          reason: "TRANSACTION_ALREADY_SETTLED",
          message: "Transaction already settled",
        },
      };

      vi.mocked(mockCybersourceClient.post).mockRejectedValue(cybersourceError);

      const request = {
        payment: mockPayment,
        amount: {
          currencyCode: "USD",
          centAmount: 5000,
        },
        merchantReference: "merchant-ref-123",
      };

      await expect(service.capturePayment(request)).rejects.toThrow(
        "Transaction already settled",
      );
    });
  });

  describe("cancelPayment", () => {
    it("should cancel payment successfully", async () => {
      const mockCancelResponse = {
        id: "cs-cancel-123",
        status: "AUTHORIZED",
        processingInformation: {
          reasonCode: "100",
        },
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue({
        data: mockCancelResponse,
      });

      vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();

      const request = {
        payment: mockPayment,
        reason: "Customer request",
      };

      const result = await service.cancelPayment(request);

      expect(result).toEqual({
        outcome: "approved",
        pspReference: "cs-cancel-123",
      });

      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/pts/v2/payments/cs-auth-123/reversals",
        expect.objectContaining({
          reason: "Customer request",
          orderInformation: {
            amountDetails: {
              totalAmount: "100.00",
              currency: "USD",
            },
          },
        }),
      );
    });

    it("should cancel payment and return correct outcome for REVERSED status", async () => {
      const mockCancelResponse = {
        id: "cs-cancel-456",
        status: "REVERSED",
        processingInformation: {
          reasonCode: "100",
        },
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue({
        statusCode: 200,
        headers: {},
        message: "Success",
        data: mockCancelResponse,
      });

      vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();

      const request = {
        payment: mockPayment,
        reason: "Test cancellation",
      };

      const result = await service.cancelPayment(request);

      expect(result.outcome).toBe("approved");
      expect(result.pspReference).toBe("cs-cancel-456");

      // Verify API call structure
      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/pts/v2/payments/cs-auth-123/reversals",
        expect.objectContaining({
          clientReferenceInformation: { code: "payment-123" },
          orderInformation: {
            amountDetails: {
              totalAmount: "100.00",
              currency: "USD",
            },
          },
          reason: "Test cancellation",
        }),
      );

      // Verify logging behavior
      expect(appLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          voidRequest: expect.anything(),
        }),
        "Sending void request to Cybersource",
      );

      expect(appLogger.info).toHaveBeenCalledWith(
        expect.objectContaining({
          paymentId: "cs-cancel-456",
          status: "REVERSED",
          reasonCode: "100",
        }),
        "Payment cancelled successfully",
      );

      // Verify CommerceTools payment update
      expect(mockCtPaymentService.updatePayment).toHaveBeenCalledWith(
        expect.objectContaining({
          id: mockPayment.id,
          pspReference: "cs-cancel-456",
        }),
      );
    });

    it("should handle cancellation errors appropriately", async () => {
      const mockError = new Error("Network error");
      vi.mocked(mockCybersourceClient.post).mockRejectedValue(mockError);

      const request = {
        payment: mockPayment,
        reason: "Test cancellation",
      };

      await expect(service.cancelPayment(request)).rejects.toThrow(
        "Unable to cancel payment with Cybersource",
      );

      expect(appLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({ error: "Network error" }),
        "Failed to cancel payment",
      );
    });

    it("should handle missing interactionId in payment transaction", async () => {
      const paymentWithoutInteractionId = {
        ...mockPayment,
        transactions: [
          {
            id: "txn-auth-123",
            type: "Authorization" as const,
            amount: {
              type: "centPrecision" as const,
              currencyCode: "USD",
              centAmount: 10000,
              fractionDigits: 2,
            },
            state: "Success" as const,
            // No interactionId
            timestamp: "2024-01-01T00:00:00Z",
          },
        ],
      };

      const request = {
        payment: paymentWithoutInteractionId,
        reason: "Test cancellation",
      };

      await expect(service.cancelPayment(request)).rejects.toThrow(
        "Unable to cancel payment with Cybersource",
      );
    });
  });

  describe("refundPayment", () => {
    it("should refund payment successfully", async () => {
      const mockRefundResponse = {
        id: "cs-refund-123",
        status: "AUTHORIZED",
        processingInformation: {
          reasonCode: "100",
        },
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue({
        data: mockRefundResponse,
      });

      vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();

      const paymentWithChargeTransaction = {
        ...mockPayment,
        transactions: [
          ...mockPayment.transactions,
          {
            id: "txn-charge-123",
            type: "Charge" as const,
            amount: {
              type: "centPrecision" as const,
              currencyCode: "USD",
              centAmount: 10000,
              fractionDigits: 2,
            },
            state: "Success" as const,
            interactionId: "cs-charge-123",
            timestamp: "2024-01-01T00:00:00Z",
          },
        ],
      };

      const request = {
        payment: paymentWithChargeTransaction,
        amount: {
          currencyCode: "USD",
          centAmount: 5000,
        },
        merchantReference: "merchant-ref-123",
      };

      const result = await service.refundPayment(request);

      expect(result).toEqual({
        outcome: "approved",
        pspReference: "cs-refund-123",
      });

      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "/pts/v2/payments/cs-charge-123/refunds",
        expect.objectContaining({
          orderInformation: {
            amountDetails: {
              totalAmount: "50.00",
              currency: "USD",
            },
          },
        }),
      );
    });

    it("should throw error when no charge transaction found", async () => {
      // Create a payment without any Charge transactions (only Authorization)
      const paymentWithoutCharge = {
        ...mockPayment,
        transactions: [
          {
            id: "txn-auth-123",
            type: "Authorization" as const,
            amount: {
              type: "centPrecision" as const,
              currencyCode: "USD",
              centAmount: 10000,
              fractionDigits: 2,
            },
            state: "Success" as const,
            interactionId: "cs-auth-123",
            timestamp: "2024-01-01T00:00:00Z",
          },
        ],
      };

      const request = {
        payment: paymentWithoutCharge,
        amount: {
          currencyCode: "USD",
          centAmount: 5000,
        },
        merchantReference: "merchant-ref-123",
      };

      await expect(service.refundPayment(request)).rejects.toThrow(
        "Unable to refund payment with Cybersource",
      );
    });

    it("should throw error when charge transaction has no interactionId", async () => {
      // Create a payment with a Charge transaction but no interactionId
      const paymentWithChargeNoInteraction = {
        ...mockPayment,
        transactions: [
          ...mockPayment.transactions,
          {
            id: "txn-charge-123",
            type: "Charge" as const,
            amount: {
              type: "centPrecision" as const,
              currencyCode: "USD",
              centAmount: 10000,
              fractionDigits: 2,
            },
            state: "Success" as const,
            // No interactionId
            timestamp: "2024-01-01T00:00:00Z",
          },
        ],
      };

      const request = {
        payment: paymentWithChargeNoInteraction,
        amount: {
          currencyCode: "USD",
          centAmount: 5000,
        },
        merchantReference: "merchant-ref-123",
      };

      await expect(service.refundPayment(request)).rejects.toThrow(
        "Unable to refund payment with Cybersource",
      );
    });
  });

  describe("confirmPayment", () => {
    it("should confirm payment and return redirect URL", async () => {
      const mockPaymentWithCustomFields = {
        ...mockPayment,
        custom: {
          type: {
            typeId: "type",
            id: "custom-type-id",
          },
          fields: {
            returnUrl: "/success",
          },
        },
      };

      vi.mocked(mockCtPaymentService.getPayment).mockResolvedValue(
        mockPaymentWithCustomFields,
      );

      const result = await service.confirmPayment({
        paymentReference: "payment-123",
      });

      expect(result).toEqual({
        redirectUrl: "/success",
      });

      expect(mockCtPaymentService.getPayment).toHaveBeenCalledWith({
        id: "payment-123",
      });
    });

    it("should use default redirect URL when no custom fields", async () => {
      vi.mocked(mockCtPaymentService.getPayment).mockResolvedValue(mockPayment);

      const result = await service.confirmPayment({
        paymentReference: "payment-123",
      });

      expect(result).toEqual({
        redirectUrl: "/",
      });
    });
  });

  describe("modifyPayment", () => {
    it("should handle cancel payment modification", async () => {
      vi.mocked(mockCtPaymentService.getPayment).mockResolvedValue(mockPayment);

      const mockCancelResponse = {
        id: "cs-cancel-123",
        status: "AUTHORIZED",
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue({
        data: mockCancelResponse,
      });

      vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();

      const request = {
        paymentId: "payment-123",
        data: {
          actions: [
            {
              action: "cancelPayment" as const,
              merchantReference: "merchant-ref-123",
            },
          ],
        },
      };

      const result = await service.modifyPayment(request);

      expect(result).toEqual({
        outcome: "approved",
      });
    });

    it("should throw error when payment not found", async () => {
      vi.mocked(mockCtPaymentService.getPayment).mockResolvedValue(null);

      const request = {
        paymentId: "payment-123",
        data: {
          actions: [
            {
              action: "cancelPayment" as const,
              merchantReference: "merchant-ref-123",
            },
          ],
        },
      };

      await expect(service.modifyPayment(request)).rejects.toThrow(
        "Payment with ID payment-123 not found",
      );
    });
  });

  describe("status", () => {
    it("should return status with health checks", async () => {
      const mockPaymentOptionsResponse = {
        data: {
          paymentOptions: ["visa", "mastercard"],
        },
      };

      vi.mocked(mockCybersourceClient.post).mockResolvedValue(
        mockPaymentOptionsResponse,
      );

      const result = await service.status();

      expect(result).toBeDefined();
      expect(mockCybersourceClient.post).toHaveBeenCalledWith(
        "pts/v2/payments-options",
        expect.objectContaining({
          clientReferenceInformation: {
            code: expect.stringMatching(/^HEALTH_CHECK_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/),
          },
        }),
      );
    });
  });

  describe("conversion methods", () => {
    it("should convert cybersource status to transaction state", () => {
      // Test the private method through public methods that use it
      expect(
        service["convertCybersourceStatusToTransactionState"]("AUTHORIZED"),
      ).toBe("Pending");
      expect(
        service["convertCybersourceStatusToTransactionState"]("DECLINED"),
      ).toBe("Failure");
      expect(
        service["convertCybersourceStatusToTransactionState"]("UNKNOWN"),
      ).toBe("Initial");
    });

    it("should convert cybersource status to outcome", () => {
      expect(service["convertCybersourceStatusToOutcome"]("AUTHORIZED")).toBe(
        "approved",
      );
      expect(service["convertCybersourceStatusToOutcome"]("DECLINED")).toBe(
        "rejected",
      );
    });
  });

  describe("handleTransaction", () => {
    it("should handle transaction successfully for amounts below threshold", async () => {
      const mockTransactionDraft = {
        cartId: "cart-123",
        amount: {
          currencyCode: "USD",
          centAmount: 5000, // Below 10000 threshold
        },
        paymentInterface: "cybersource",
      };

      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart);
      vi.mocked(mockCtPaymentService.createPayment).mockResolvedValue(
        mockPayment,
      );
      vi.mocked(mockCtCartService.addPayment).mockResolvedValue();
      vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();

      const result = await service.handleTransaction(mockTransactionDraft);

      expect(result).toEqual({
        transactionStatus: {
          errors: [],
          state: "Pending",
        },
      });

      expect(mockCtPaymentService.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          amountPlanned: mockTransactionDraft.amount,
          paymentMethodInfo: {
            paymentInterface: "cybersource",
          },
        }),
      );
    });

    it("should handle transaction with failure for amounts above threshold", async () => {
      const mockTransactionDraft = {
        cartId: "cart-123",
        amount: {
          currencyCode: "USD",
          centAmount: 15000, // Above 10000 threshold
        },
        paymentInterface: "cybersource",
      };

      vi.mocked(mockCtCartService.getCart).mockResolvedValue(mockCart);
      vi.mocked(mockCtPaymentService.createPayment).mockResolvedValue(
        mockPayment,
      );
      vi.mocked(mockCtCartService.addPayment).mockResolvedValue();
      vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();

      const result = await service.handleTransaction(mockTransactionDraft);

      expect(result).toEqual({
        transactionStatus: {
          errors: [
            {
              code: "PaymentRejected",
              message: `Payment '${mockPayment.id}' has been rejected.`,
            },
          ],
          state: "Failed",
        },
      });
    });
  });

  describe("getSupportedPaymentComponents", () => {
    it("should throw not implemented error", async () => {

      const result = await service.getSupportedPaymentComponents();

      expect (result).toEqual({
        dropins: [],
        components: [
          {
            type: "card",
          },
        ],
      });
    });
  });
});
