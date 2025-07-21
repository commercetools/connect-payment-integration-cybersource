import { describe, it, expect, beforeEach, vi, type MockedFunction } from "vitest";
import type { FastifyRequest, FastifyReply, FastifyError } from "fastify";
import type { FastifySchemaValidationError } from "fastify/types/schema";
import {
	errorHandler,
	classifyError,
	type ErrorClassification,
} from "../../../../src/libs/fastify/error-handler";
import {
	ErrorAuthErrorResponse,
	ErrorGeneral,
	ErrorInvalidField,
	ErrorInvalidJsonInput,
	ErrorRequiredField,
	Errorx,
	MultiErrorx,
} from "@commercetools/connect-payments-sdk";
import { log } from "../../../../src/libs/logger";

// Mock dependencies
vi.mock("../../../../src/libs/logger");

describe("Error Handler", () => {
	let mockRequest: FastifyRequest;
	let mockReply: FastifyReply;
	let mockLog: typeof log;

	beforeEach(() => {
		vi.clearAllMocks();

		// Mock FastifyRequest
		mockRequest = {
			body: {},
		} as FastifyRequest;

		// Mock FastifyReply
		mockReply = {
			status: vi.fn().mockReturnThis(),
			code: vi.fn().mockReturnThis(),
			send: vi.fn().mockReturnThis(),
		} as unknown as FastifyReply;

		// Mock Logger
		mockLog = {
			warn: vi.fn(),
			error: vi.fn(),
			debug: vi.fn(),
		} as any;
		vi.mocked(log).warn = mockLog.warn;
		vi.mocked(log).error = mockLog.error;
		vi.mocked(log).debug = mockLog.debug;
	});

	describe("classifyError", () => {
		describe("non-Error objects", () => {
			it("should handle non-Error objects", () => {
				const result = classifyError("string error");

				expect(result).toEqual({
					statusCode: 500,
					error: "Internal Server Error",
					message: "An unexpected error occurred",
					isClientError: false,
				});
			});

			it("should handle null/undefined", () => {
				const result = classifyError(null);

				expect(result).toEqual({
					statusCode: 500,
					error: "Internal Server Error",
					message: "An unexpected error occurred",
					isClientError: false,
				});
			});
		});

		describe("validation errors (400)", () => {
			it("should classify validation failed errors", () => {
				const error = new Error("validation failed for required field");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Bad Request");
				expect(result.isClientError).toBe(true);
			});

			it("should classify required field errors", () => {
				const error = new Error("field is required");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.isClientError).toBe(true);
			});

			it("should classify missing fields errors with field extraction", () => {
				const error = new Error("missing one or more fields: email, firstName");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Validation Error");
				expect(result.message).toContain("Missing required fields");
				expect(result.isClientError).toBe(true);
			});

			it("should classify invalid data errors", () => {
				const error = new Error("invalid data provided");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Validation Error");
				expect(result.message).toContain("Invalid fields");
				expect(result.isClientError).toBe(true);
			});

			it("should handle cybersource validation errors with structured details", () => {
				const error = new Error("missing one or more fields") as any;
				error.name = "CybersourceError";
				error.details = {
					details: [
						{ field: "orderInformation.billTo.email" },
						{ field: "orderInformation.billTo.firstName" },
					],
				};

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Validation Error");
				expect(result.message).toContain("email address, first name");
				expect(result.isClientError).toBe(true);
			});

			it("should handle JSON field references in error messages", () => {
				const error = new Error(
					'missing one or more fields "field": "orderInformation.billTo.lastName"',
				);

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Validation Error");
				expect(result.message).toContain("last name");
				expect(result.isClientError).toBe(true);
			});

			it("should fallback to field detection from required fields list", () => {
				const error = new Error("missing one or more fields currency");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Validation Error");
				expect(result.message).toContain("currency");
				expect(result.isClientError).toBe(true);
			});
		});

		describe("cart/payment state errors (400)", () => {
			it("should classify cart already paid errors", () => {
				const error = new Error("cart has already been paid");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Error");
				expect(result.isClientError).toBe(true);
			});

			it("should classify payment amount errors", () => {
				const error = new Error("payment amount mismatch");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Error");
				expect(result.isClientError).toBe(true);
			});

			it("should classify cart not found errors", () => {
				const error = new Error("cart not found");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Payment Error");
				expect(result.isClientError).toBe(true);
			});
		});

		describe("transaction state errors (400)", () => {
			it("should classify already settled errors", () => {
				const error = new Error("transaction has already been settled");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Transaction Already Processed");
				expect(result.isClientError).toBe(true);
			});

			it("should classify already refunded errors", () => {
				const error = new Error("transaction has already been refunded");

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Transaction Already Processed");
				expect(result.isClientError).toBe(true);
			});

			it("should classify errors by name", () => {
				const error = new Error("Payment processing failed");
				error.name = "TransactionAlreadyReversedOrSettled";

				const result = classifyError(error);

				expect(result.statusCode).toBe(400);
				expect(result.error).toBe("Transaction Already Processed");
				expect(result.isClientError).toBe(true);
			});
		});

		describe("authentication/session errors (401)", () => {
			it("should classify session not active errors", () => {
				const error = new Error("session not active");

				const result = classifyError(error);

				expect(result.statusCode).toBe(401);
				expect(result.error).toBe("Session Not Active");
				expect(result.message).toContain("session has expired");
				expect(result.isClientError).toBe(true);
			});

			it("should classify unauthorized errors", () => {
				const error = new Error("unauthorized access");

				const result = classifyError(error);

				expect(result.statusCode).toBe(401);
				expect(result.isClientError).toBe(true);
			});

			it("should classify errors by name", () => {
				const error = new Error("Authentication failed");
				error.name = "SessionError";

				const result = classifyError(error);

				expect(result.statusCode).toBe(401);
				expect(result.isClientError).toBe(true);
			});
		});

		describe("not found errors (404)", () => {
			it("should classify not found errors", () => {
				const error = new Error("resource not found");

				const result = classifyError(error);

				expect(result.statusCode).toBe(404);
				expect(result.error).toBe("Not Found");
				expect(result.isClientError).toBe(true);
			});

			it("should classify does not exist errors", () => {
				const error = new Error("payment does not exist");

				const result = classifyError(error);

				expect(result.statusCode).toBe(404);
				expect(result.isClientError).toBe(true);
			});
		});

		describe("conflict errors (409)", () => {
			it("should classify concurrent modification errors", () => {
				const error = new Error("concurrent modification detected");

				const result = classifyError(error);

				expect(result.statusCode).toBe(409);
				expect(result.error).toBe("Conflict");
				expect(result.message).toContain("modified by another process");
				expect(result.isClientError).toBe(true);
			});

			it("should classify version mismatch errors", () => {
				const error = new Error("version mismatch");

				const result = classifyError(error);

				expect(result.statusCode).toBe(409);
				expect(result.isClientError).toBe(true);
			});
		});

		describe("payment processing errors (502)", () => {
			it("should classify cybersource connection errors", () => {
				const error = new Error("cybersource connection timeout");

				const result = classifyError(error);

				expect(result.statusCode).toBe(502);
				expect(result.error).toBe("Payment Processing Error");
				expect(result.message).toContain("error occurred while processing");
				expect(result.isClientError).toBe(false);
			});

			it("should classify payment processor errors", () => {
				const error = new Error("payment processor unavailable");

				const result = classifyError(error);

				expect(result.statusCode).toBe(502);
				expect(result.isClientError).toBe(false);
			});

			it("should classify external service errors", () => {
				const error = new Error("external service error");

				const result = classifyError(error);

				expect(result.statusCode).toBe(502);
				expect(result.isClientError).toBe(false);
			});
		});

		describe("internal server errors (500)", () => {
			it("should default to 500 for unclassified errors", () => {
				const error = new Error("some unexpected error");

				const result = classifyError(error);

				expect(result.statusCode).toBe(500);
				expect(result.error).toBe("Internal Server Error");
				expect(result.message).toContain("unexpected error occurred");
				expect(result.isClientError).toBe(false);
			});
		});
	});

	describe("errorHandler", () => {
		describe("cybersource payment errors", () => {
			it("should handle cybersource errors with client error classification", () => {
				const error = new Error("missing one or more fields");
				error.name = "CybersourceError";

				errorHandler(error, mockRequest, mockReply);

				expect(mockLog.warn).toHaveBeenCalledWith(
					"Client error: Payment Validation Error",
					expect.objectContaining({
						error: "missing one or more fields",
						errorName: "CybersourceError",
						statusCode: 400,
					}),
				);
				expect(mockReply.status).toHaveBeenCalledWith(400);
				expect(mockReply.send).toHaveBeenCalledWith({
					error: "Payment Validation Error",
					message: expect.stringContaining("Missing required fields"),
				});
			});

			it("should handle cybersource errors with server error classification", () => {
				const error = new Error("cybersource connection failed");

				errorHandler(error, mockRequest, mockReply);

				expect(mockLog.error).toHaveBeenCalledWith(
					"Server error: Payment Processing Error",
					expect.objectContaining({
						error: "cybersource connection failed",
						statusCode: 502,
						stack: expect.any(String),
					}),
				);
				expect(mockReply.status).toHaveBeenCalledWith(502);
			});
		});

		describe("fastify validation errors", () => {
			it("should handle fastify validation errors", () => {
				const error = {
					name: "SchemaError",
					message: "Schema check failed",
					validation: [
						{
							keyword: "required",
							instancePath: "",
							schemaPath: "#/required",
							params: { missingProperty: "email" },
						},
					],
				} as FastifyError;

				errorHandler(error, mockRequest, mockReply);

				expect(mockReply.code).toHaveBeenCalled();
				expect(mockReply.send).toHaveBeenCalledWith(
					expect.objectContaining({
						errors: expect.arrayContaining([
							expect.objectContaining({
								code: "RequiredField",
								message: expect.stringContaining("email"),
							}),
						]),
					}),
				);
			});

			it("should handle enum validation errors", () => {
				const error = {
					name: "SchemaError",
					message: "Schema check failed",
					validation: [
						{
							keyword: "enum",
							instancePath: "/status",
							schemaPath: "#/properties/status/enum",
							params: { allowedValues: ["active", "inactive"] },
						},
					],
				} as FastifyError;

				mockRequest.body = { status: "unknown" };

				errorHandler(error, mockRequest, mockReply);

				expect(mockReply.send).toHaveBeenCalledWith(
					expect.objectContaining({
						errors: expect.arrayContaining([
							expect.objectContaining({
								code: "InvalidField",
							}),
						]),
					}),
				);
			});

			it("should handle unmappable validation errors", () => {
				const error = {
					name: "SchemaError",
					message: "Schema check failed",
					validation: [
						{
							keyword: "unknown",
							instancePath: "/data",
							schemaPath: "#/properties/data/unknown",
							params: {},
						},
					],
				} as FastifyError;

				errorHandler(error, mockRequest, mockReply);

				expect(mockReply.send).toHaveBeenCalledWith(
					expect.objectContaining({
						errors: expect.arrayContaining([
							expect.objectContaining({
								code: "InvalidJsonInput",
							}),
						]),
					}),
				);
			});
		});

		describe("auth error response", () => {
			it("should handle auth error responses", () => {
				const error = new ErrorAuthErrorResponse("Authentication failed", 401);

				errorHandler(error, mockRequest, mockReply);

				expect(mockReply.code).toHaveBeenCalledWith(401);
				expect(mockReply.send).toHaveBeenCalledWith(
					expect.objectContaining({
						error: expect.any(String),
						error_description: expect.any(String),
						statusCode: 401,
					}),
				);
			});
		});

		describe("errorx instances", () => {
			it("should handle single Errorx", () => {
				const error = new ErrorGeneral("Something went wrong");

				errorHandler(error, mockRequest, mockReply);

				expect(mockReply.code).toHaveBeenCalledWith(error.httpErrorStatus);
				expect(mockReply.send).toHaveBeenCalledWith(
					expect.objectContaining({
						message: "Something went wrong",
						errors: expect.arrayContaining([
							expect.objectContaining({
								code: error.code,
								message: error.message,
							}),
						]),
					}),
				);
			});

			it("should handle MultiErrorx", () => {
				const error1 = new ErrorRequiredField("email");
				const error2 = new ErrorRequiredField("firstName");
				const multiError = new MultiErrorx([error1, error2]);

				errorHandler(multiError, mockRequest, mockReply);

				expect(mockReply.send).toHaveBeenCalledWith(
					expect.objectContaining({
						errors: expect.arrayContaining([
							expect.objectContaining({ code: "RequiredField" }),
							expect.objectContaining({ code: "RequiredField" }),
						]),
					}),
				);
			});
		});

		describe("generic error fallback", () => {
			it("should handle generic errors as internal server errors", () => {
				const error = new Error("Unexpected error");

				errorHandler(error, mockRequest, mockReply);

				expect(mockReply.code).toHaveBeenCalledWith(500);
				expect(mockReply.send).toHaveBeenCalledWith(
					expect.objectContaining({
						message: "Internal server error.",
						errors: expect.arrayContaining([
							expect.objectContaining({
								code: "General",
								message: "Internal server error.",
							}),
						]),
					}),
				);
			});
		});

		describe("logging behavior", () => {
			it("should skip logging for errors with skipLog=true", () => {
				const error = new ErrorGeneral("Debug error", { skipLog: true });

				errorHandler(error, mockRequest, mockReply);

				expect(mockLog.debug).toHaveBeenCalledWith("Debug error", error);
				expect(mockLog.error).not.toHaveBeenCalled();
			});

			it("should log errors with skipLog=false", () => {
				const error = new ErrorGeneral("Important error", { skipLog: false });

				errorHandler(error, mockRequest, mockReply);

				expect(mockLog.error).toHaveBeenCalledWith("Important error", error);
				expect(mockLog.debug).not.toHaveBeenCalled();
			});
		});
	});

	describe("field extraction", () => {
		it("should extract fields from cybersource error with structured details", () => {
			const error = new Error("missing one or more fields") as any;
			error.name = "CybersourceError";
			error.details = {
				details: [
					{ field: "orderInformation.amountDetails.currency" },
					{ field: "orderInformation.billTo.firstName" },
					{ field: "orderInformation.shipTo.postalCode" },
				],
			};

			const result = classifyError(error);

			expect(result.message).toContain("currency");
			expect(result.message).toContain("first name");
			expect(result.message).toContain("shipping postal code");
		});

		it("should handle field extraction errors gracefully", () => {
			const error = new Error("missing one or more fields") as any;
			error.name = "CybersourceError";
			error.details = "invalid details format";

			const result = classifyError(error);

			expect(result.statusCode).toBe(400);
			expect(result.message).toContain("required fields");
		});
	});

	describe("cybersource error detection", () => {
		it("should detect cybersource errors by name", () => {
			const error = new Error("Some error");
			error.name = "CybersourceError";

			errorHandler(error, mockRequest, mockReply);

			expect(mockReply.status).toHaveBeenCalled();
			expect(mockReply.send).toHaveBeenCalledWith(
				expect.objectContaining({
					error: expect.any(String),
					message: expect.any(String),
				}),
			);
		});

		it("should detect payment-related errors", () => {
			const error = new Error("payment validation failed");

			errorHandler(error, mockRequest, mockReply);

			expect(mockReply.status).toHaveBeenCalledWith(400);
		});

		it("should detect session-related errors", () => {
			const error = new Error("session expired");

			errorHandler(error, mockRequest, mockReply);

			expect(mockReply.status).toHaveBeenCalledWith(401);
		});
	});
});