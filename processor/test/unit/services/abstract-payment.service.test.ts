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
	Payment,
} from "@commercetools/connect-payments-sdk";
import {
	ErrorInvalidJsonInput,
	ErrorInvalidOperation,
} from "@commercetools/connect-payments-sdk";
import AbstractPaymentService from "../../../src/services/abstract-payment.service";
import {
	PaymentModificationStatus,
	type PaymentIntentResponseSchemaDTO,
} from "../../../src/dtos/operations/payment-intents.dto";
import type {
	CancelPaymentRequest,
	CapturePaymentRequest,
	RefundPaymentRequest,
	PaymentProviderModificationResponse,
	ConfigResponse,
	StatusResponse,
} from "../../../src/services/types/operation.type";
import type { TransactionDraftDTO } from "../../../src/dtos/operations/transaction.dto";
import type { SupportedPaymentComponentsSchemaDTO } from "../../../src/dtos/operations/payment-componets.dto";

// Concrete implementation for testing
class TestPaymentService extends AbstractPaymentService {
	public capturePaymentSpy = vi.fn();
	public cancelPaymentSpy = vi.fn();
	public refundPaymentSpy = vi.fn();

	async config(): Promise<ConfigResponse> {
		return { clientKey: "test", environment: "test" };
	}

	async status(): Promise<StatusResponse> {
		return { body: {} };
	}

	async getSupportedPaymentComponents(): Promise<SupportedPaymentComponentsSchemaDTO> {
		return { components: [], dropins: [] };
	}

	async capturePayment(
		request: CapturePaymentRequest,
	): Promise<PaymentProviderModificationResponse> {
		this.capturePaymentSpy(request);
		return {
			outcome: PaymentModificationStatus.APPROVED,
			pspReference: "capture-ref-123",
		};
	}

	async cancelPayment(
		request: CancelPaymentRequest,
	): Promise<PaymentProviderModificationResponse> {
		this.cancelPaymentSpy(request);
		return {
			outcome: PaymentModificationStatus.APPROVED,
			pspReference: "cancel-ref-123",
		};
	}

	async refundPayment(
		request: RefundPaymentRequest,
	): Promise<PaymentProviderModificationResponse> {
		this.refundPaymentSpy(request);
		return {
			outcome: PaymentModificationStatus.APPROVED,
			pspReference: "refund-ref-123",
		};
	}

	async handleTransaction(
		transactionDraft: TransactionDraftDTO,
	): Promise<any> {
		return { transactionStatus: { state: "Pending", errors: [] } };
	}
}

describe("AbstractPaymentService", () => {
	let service: TestPaymentService;
	let mockCtCartService: CommercetoolsCartService;
	let mockCtPaymentService: CommercetoolsPaymentService;

	const mockPayment: Payment = {
		id: "payment-123",
		version: 1,
		amountPlanned: {
			type: "centPrecision",
			currencyCode: "USD",
			centAmount: 10000,
			fractionDigits: 2,
		},
		transactions: [],
		interfaceInteractions: [],
		paymentStatus: {},
		createdAt: "2024-01-01T00:00:00Z",
		lastModifiedAt: "2024-01-01T00:00:00Z",
	};

	beforeEach(() => {
		vi.clearAllMocks();

		mockCtCartService = {
			getCart: vi.fn(),
			getPaymentAmount: vi.fn(),
			addPayment: vi.fn(),
		} as unknown as CommercetoolsCartService;

		mockCtPaymentService = {
			getPayment: vi.fn(),
			createPayment: vi.fn(),
			updatePayment: vi.fn(),
		} as unknown as CommercetoolsPaymentService;

		service = new TestPaymentService(
			mockCtCartService,
			mockCtPaymentService,
		);
	});

	describe("constructor", () => {
		it("should initialize with cart and payment services", () => {
			expect(service["ctCartService"]).toBe(mockCtCartService);
			expect(service["ctPaymentService"]).toBe(mockCtPaymentService);
		});
	});

	describe("modifyPayment", () => {
		beforeEach(() => {
			vi.mocked(mockCtPaymentService.getPayment).mockResolvedValue(
				mockPayment,
			);
			vi.mocked(mockCtPaymentService.updatePayment).mockResolvedValue();
		});

		it("should handle capture payment modification", async () => {
			const updatedPayment = { ...mockPayment, version: 2 };
			
			// Mock the first update to return updated payment, second update returns void
			vi.mocked(mockCtPaymentService.updatePayment)
				.mockResolvedValueOnce(updatedPayment)
				.mockResolvedValueOnce();

			const request = {
				paymentId: "payment-123",
				data: {
					actions: [
						{
							action: "capturePayment",
							amount: {
								currencyCode: "USD",
								centAmount: 5000,
							},
							merchantReference: "merchant-ref-123",
						},
					],
				},
			};

			const result = await service.modifyPayment(request);

			expect(result).toEqual({
				outcome: PaymentModificationStatus.APPROVED,
			});

			expect(mockCtPaymentService.getPayment).toHaveBeenCalledWith({
				id: "payment-123",
			});

			expect(mockCtPaymentService.updatePayment).toHaveBeenCalledTimes(2);

			// First update - set transaction to Initial
			expect(mockCtPaymentService.updatePayment).toHaveBeenNthCalledWith(1, {
				id: "payment-123",
				transaction: {
					type: "Charge",
					amount: {
						currencyCode: "USD",
						centAmount: 5000,
					},
					state: "Initial",
				},
			});

			// Second update - set final state
			expect(mockCtPaymentService.updatePayment).toHaveBeenNthCalledWith(2, {
				id: "payment-123",
				transaction: {
					type: "Charge",
					amount: {
						currencyCode: "USD",
						centAmount: 5000,
					},
					interactionId: "capture-ref-123",
					state: "Success",
				},
			});

			expect(service.capturePaymentSpy).toHaveBeenCalledWith({
				amount: {
					currencyCode: "USD",
					centAmount: 5000,
				},
				payment: updatedPayment,
				merchantReference: "merchant-ref-123",
			});
		});

		it("should handle cancel payment modification", async () => {
			const updatedPayment = { ...mockPayment, version: 2 };
			
			vi.mocked(mockCtPaymentService.updatePayment)
				.mockResolvedValueOnce(updatedPayment)
				.mockResolvedValueOnce();

			const request = {
				paymentId: "payment-123",
				data: {
					actions: [
						{
							action: "cancelPayment",
							merchantReference: "merchant-ref-123",
						},
					],
				},
			};

			const result = await service.modifyPayment(request);

			expect(result).toEqual({
				outcome: PaymentModificationStatus.APPROVED,
			});

			expect(mockCtPaymentService.updatePayment).toHaveBeenNthCalledWith(1, {
				id: "payment-123",
				transaction: {
					type: "CancelAuthorization",
					amount: mockPayment.amountPlanned, // Uses payment amount for cancel
					state: "Initial",
				},
			});

			expect(service.cancelPaymentSpy).toHaveBeenCalledWith({
				payment: updatedPayment,
				merchantReference: "merchant-ref-123",
			});
		});

		it("should handle refund payment modification", async () => {
			const updatedPayment = { ...mockPayment, version: 2 };
			
			vi.mocked(mockCtPaymentService.updatePayment)
				.mockResolvedValueOnce(updatedPayment)
				.mockResolvedValueOnce();

			const request = {
				paymentId: "payment-123",
				data: {
					actions: [
						{
							action: "refundPayment",
							amount: {
								currencyCode: "USD",
								centAmount: 5000,
							},
							merchantReference: "merchant-ref-123",
						},
					],
				},
			};

			const result = await service.modifyPayment(request);

			expect(result).toEqual({
				outcome: PaymentModificationStatus.APPROVED,
			});

			expect(mockCtPaymentService.updatePayment).toHaveBeenNthCalledWith(1, {
				id: "payment-123",
				transaction: {
					type: "Refund",
					amount: {
						currencyCode: "USD",
						centAmount: 5000,
					},
					state: "Initial",
				},
			});

			expect(service.refundPaymentSpy).toHaveBeenCalledWith({
				amount: {
					currencyCode: "USD",
					centAmount: 5000,
				},
				payment: updatedPayment,
				merchantReference: "merchant-ref-123",
			});
		});
	});

	describe("convertPaymentModificationOutcomeToState", () => {
		it("should convert RECEIVED to Pending", () => {
			const result = service["convertPaymentModificationOutcomeToState"](
				PaymentModificationStatus.RECEIVED,
			);
			expect(result).toBe("Pending");
		});

		it("should convert APPROVED to Success", () => {
			const result = service["convertPaymentModificationOutcomeToState"](
				PaymentModificationStatus.APPROVED,
			);
			expect(result).toBe("Success");
		});

		it("should convert REJECTED to Failure", () => {
			const result = service["convertPaymentModificationOutcomeToState"](
				PaymentModificationStatus.REJECTED,
			);
			expect(result).toBe("Failure");
		});

		it("should convert unknown status to Failure", () => {
			const result = service["convertPaymentModificationOutcomeToState"](
				"UNKNOWN" as PaymentModificationStatus,
			);
			expect(result).toBe("Failure");
		});
	});

	describe("getPaymentTransactionType", () => {
		it("should return CancelAuthorization for cancelPayment", () => {
			const result = service["getPaymentTransactionType"]("cancelPayment");
			expect(result).toBe("CancelAuthorization");
		});

		it("should return Charge for capturePayment", () => {
			const result = service["getPaymentTransactionType"]("capturePayment");
			expect(result).toBe("Charge");
		});

		it("should return Refund for refundPayment", () => {
			const result = service["getPaymentTransactionType"]("refundPayment");
			expect(result).toBe("Refund");
		});

		it("should throw ErrorInvalidJsonInput for unknown action", () => {
			expect(() =>
				service["getPaymentTransactionType"]("unknownAction"),
			).toThrow(ErrorInvalidJsonInput);
		});
	});

	describe("processPaymentModification", () => {
		it("should call cancelPayment for CancelAuthorization", async () => {
			const result = await service["processPaymentModification"](
				mockPayment,
				"CancelAuthorization",
				mockPayment.amountPlanned,
				"merchant-ref",
			);

			expect(result).toEqual({
				outcome: PaymentModificationStatus.APPROVED,
				pspReference: "cancel-ref-123",
			});

			expect(service.cancelPaymentSpy).toHaveBeenCalledWith({
				payment: mockPayment,
				merchantReference: "merchant-ref",
			});
		});

		it("should call capturePayment for Charge", async () => {
			const amount = {
				currencyCode: "USD",
				centAmount: 5000,
			};

			const result = await service["processPaymentModification"](
				mockPayment,
				"Charge",
				amount,
				"merchant-ref",
			);

			expect(result).toEqual({
				outcome: PaymentModificationStatus.APPROVED,
				pspReference: "capture-ref-123",
			});

			expect(service.capturePaymentSpy).toHaveBeenCalledWith({
				amount,
				payment: mockPayment,
				merchantReference: "merchant-ref",
			});
		});

		it("should call refundPayment for Refund", async () => {
			const amount = {
				currencyCode: "USD",
				centAmount: 5000,
			};

			const result = await service["processPaymentModification"](
				mockPayment,
				"Refund",
				amount,
				"merchant-ref",
			);

			expect(result).toEqual({
				outcome: PaymentModificationStatus.APPROVED,
				pspReference: "refund-ref-123",
			});

			expect(service.refundPaymentSpy).toHaveBeenCalledWith({
				amount,
				payment: mockPayment,
				merchantReference: "merchant-ref",
			});
		});

		it("should throw ErrorInvalidOperation for unsupported transaction type", async () => {
			await expect(
				service["processPaymentModification"](
					mockPayment,
					"UnsupportedType",
					mockPayment.amountPlanned,
				),
			).rejects.toThrow(ErrorInvalidOperation);
		});
	});
});